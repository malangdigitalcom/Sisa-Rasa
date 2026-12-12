import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Flame,
  RotateCcw,
  ShoppingBasket,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BAHAN_POPULER,
  computeRecommendations,
  DurationFilter,
  parseIngredientInput,
  ScoredRecipe,
} from './data/recipes';
import { kitchenAudio } from './audio/kitchenAudio';
import {
  CameraPreset,
  HoverInfo,
  KitchenSceneController,
} from './three/kitchenScene';

type DockTab = 'pantry' | 'recipes' | 'shopping';

const CAMERA_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Dapur' },
  { id: 'fridge', label: 'Kulkas' },
  { id: 'prep', label: 'Talenan' },
  { id: 'stove', label: 'Kompor' },
  { id: 'serve', label: 'Hasil' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<KitchenSceneController | null>(null);

  const [rawInput, setRawInput] = useState<string>('telur, sawi putih, tahu, bawang putih');
  const [maxDuration, setMaxDuration] = useState<DurationFilter>('semua');
  const [activeTab, setActiveTab] = useState<DockTab>('pantry');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [fridgeOpen, setFridgeOpen] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const [checkedShopping, setCheckedShopping] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeCookedRecipe, setActiveCookedRecipe] = useState<ScoredRecipe | null>(null);
  const [cookingState, setCookingState] = useState<{
    active: boolean;
    done: boolean;
    progress: number;
    recipeName: string | null;
  }>({
    active: false,
    done: false,
    progress: 0,
    recipeName: null,
  });

  const selectedIngredients = useMemo(() => parseIngredientInput(rawInput), [rawInput]);

  const { resepTerpilih, belanjaGabungan, bahanTerpakaiCount } = useMemo(
    () => computeRecommendations(selectedIngredients, maxDuration),
    [selectedIngredients, maxDuration],
  );

  const toggleIngredient = useCallback((id: string) => {
    setNotice(null);
    setRawInput((prev) => {
      const current = parseIngredientInput(prev);
      const exists = current.includes(id.toLowerCase());
      const next = exists
        ? current.filter((item) => item !== id.toLowerCase())
        : [...current, id.toLowerCase()];
      return next.join(', ');
    });
  }, []);

  // Keep refs updated so Three.js callbacks never go stale
  const toggleRef = useRef(toggleIngredient);
  toggleRef.current = toggleIngredient;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new KitchenSceneController(container, {
      onToggleIngredient: (id) => toggleRef.current(id),
      onFridgeStateChange: (open) => setFridgeOpen(open),
      onHoverChange: (info) => setHoverInfo(info),
      onCookingProgress: (progress, active, recipeName) => {
        const done = !active && progress >= 1;
        setCookingState({
          active,
          done,
          progress,
          recipeName,
        });
        if (done) {
          setCameraPreset('serve');
        }
      },
      onStoveClick: () => {
        setCameraPreset('stove');
        setActiveTab('recipes');
        setDockCollapsed(false);
      },
    });
    sceneRef.current = controller;

    const canvas = container.querySelector('canvas');
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    canvas?.addEventListener('webglcontextlost', handleContextLost);
    canvas?.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
      canvas?.removeEventListener('webglcontextlost', handleContextLost);
      canvas?.removeEventListener('webglcontextrestored', handleContextRestored);
      controller.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync selected ingredients into 3D scene highlights & cutting board
  useEffect(() => {
    sceneRef.current?.syncSelectedIngredients(selectedIngredients);
  }, [selectedIngredients]);

  // Keyboard shortcut H to toggle dock visibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCameraChange = (preset: CameraPreset) => {
    setCameraPreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  };

  const handleFridgeToggle = () => {
    const next = !fridgeOpen;
    sceneRef.current?.setFridgeOpen(next);
    if (next) {
      setCameraPreset('fridge');
      sceneRef.current?.setCameraPreset('fridge');
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    kitchenAudio.setMuted(next);
  };

  const handleReset = () => {
    setRawInput('');
    setMaxDuration('semua');
    setCheckedShopping({});
    setNotice(null);
    setActiveCookedRecipe(null);
    setCookingState({ active: false, done: false, progress: 0, recipeName: null });
    sceneRef.current?.stopCooking();
    sceneRef.current?.clearPlatedDish();
    sceneRef.current?.setFridgeOpen(false);
    handleCameraChange('overview');
    setActiveTab('pantry');
  };

  const handleFindRecipes = () => {
    if (selectedIngredients.length === 0) {
      setNotice('Pilih minimal 1 bahan dari kulkas 3D atau daftar di bawah.');
      return;
    }
    setNotice(null);
    setActiveTab('recipes');
    handleCameraChange('prep');
  };

  const handleCookRecipe = (recipe: ScoredRecipe) => {
    setActiveCookedRecipe(recipe);
    setCameraPreset('stove');
    setDockCollapsed(false);
    sceneRef.current?.startCooking(recipe);
  };

  const handlePreviewDish = (recipe: ScoredRecipe) => {
    setActiveCookedRecipe(recipe);
    setCameraPreset('serve');
    setDockCollapsed(false);
    sceneRef.current?.previewDishResult(recipe);
  };

  const handleClearPlated = () => {
    setActiveCookedRecipe(null);
    setCookingState({ active: false, done: false, progress: 0, recipeName: null });
    sceneRef.current?.clearPlatedDish();
    handleCameraChange('overview');
  };

  const handleCopyShopping = async () => {
    if (belanjaGabungan.length === 0) return;
    const text =
      'Daftar Belanja Tambahan (SisaRasa):\n' +
      belanjaGabungan.map((item) => `- ${item}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice('Salin otomatis diblokir browser; silakan catat item di daftar.');
    }
  };

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#181614] text-stone-100">
      {/* Dedicated WebGL Mount */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Fallback if WebGL context is lost */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#181614] p-6">
          <div className="max-w-md rounded-xl border border-stone-700 bg-[#221E1A] p-6 text-center">
            <h2 className="font-display text-xl font-semibold text-stone-100">
              Tampilan 3D Dijeda
            </h2>
            <p className="mt-2 text-sm text-stone-300">
              Konteks grafis WebGL terputus. Muat ulang halaman untuk melanjutkan simulasi dapur.
            </p>
          </div>
        </div>
      )}

      {/* Responsive Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-10 flex flex-col gap-2 px-3 pt-[max(0.65rem,env(safe-area-inset-top))] sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:py-3">
        {/* Row 1 on mobile/tablet: Brand left + Quick Actions right */}
        <div className="flex items-center justify-between gap-2 w-full lg:w-auto">
          <div className="pointer-events-auto min-w-0 rounded-xl border border-stone-700/70 bg-[#211D1A]/95 px-3 py-2 sm:px-4 sm:py-2.5 shadow-lg">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-stone-50 whitespace-nowrap shrink-0">
                SisaRasa
              </h1>
              <span className="truncate text-[11px] sm:text-xs text-stone-400 tabular-nums">
                {selectedIngredients.length} bahan · {resepTerpilih.length} menu
              </span>
            </div>
          </div>

          {/* Mobile/Tablet inline actions (kept on same row as brand) */}
          <div className="pointer-events-auto flex lg:hidden items-center gap-1 rounded-xl border border-stone-700/70 bg-[#211D1A]/95 p-1 shadow-lg shrink-0">
            <button
              type="button"
              onClick={handleFridgeToggle}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                fridgeOpen
                  ? 'bg-amber-600 text-white'
                  : 'text-stone-200 hover:bg-stone-800'
              }`}
            >
              {fridgeOpen ? 'Tutup' : 'Kulkas'}
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'Nyalakan suara dapur' : 'Bisukan suara dapur'}
              aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
              className="rounded-lg p-1.5 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Reset bahan"
              aria-label="Reset bahan"
              className="rounded-lg p-1.5 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Camera presets + Desktop Actions */}
        <div className="flex items-center justify-between gap-2 w-full lg:w-auto">
          <div
            className="pointer-events-auto no-scrollbar flex w-full lg:w-auto items-center justify-between sm:justify-start gap-1 overflow-x-auto rounded-xl border border-stone-700/70 bg-[#211D1A]/95 p-1 shadow-lg"
            role="group"
            aria-label="Sudut kamera dapur"
          >
            <Camera className="ml-1.5 mr-0.5 hidden sm:block h-3.5 w-3.5 text-stone-400 shrink-0" />
            {CAMERA_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleCameraChange(btn.id)}
                className={`flex-1 sm:flex-none rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cameraPreset === btn.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Desktop Fridge quick toggle + Audio + Reset */}
          <div className="pointer-events-auto hidden lg:flex items-center gap-1.5 rounded-xl border border-stone-700/70 bg-[#211D1A]/95 p-1 shadow-lg shrink-0">
            <button
              type="button"
              onClick={handleFridgeToggle}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                fridgeOpen
                  ? 'bg-amber-600 text-white'
                  : 'text-stone-200 hover:bg-stone-800'
              }`}
            >
              {fridgeOpen ? 'Tutup Kulkas' : 'Buka Kulkas'}
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'Nyalakan suara dapur' : 'Bisukan suara dapur'}
              aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
              className="rounded-lg p-1.5 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Reset bahan"
              aria-label="Reset bahan"
              className="rounded-lg p-1.5 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* 3D Hover Tooltip */}
      {hoverInfo && (
        <div
          className="pointer-events-none fixed z-20 rounded-lg border border-stone-600 bg-[#1B1815]/95 px-3 py-1.5 shadow-xl"
          style={{
            left: Math.min(hoverInfo.x + 14, window.innerWidth - 220),
            top: Math.max(hoverInfo.y - 48, 64),
          }}
        >
          <p className="text-xs font-semibold text-stone-100">{hoverInfo.label}</p>
          <p className="text-[11px] text-stone-400">{hoverInfo.hint}</p>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.65rem,env(safe-area-inset-bottom))] z-10 flex flex-col items-center px-2.5 sm:px-4">
        {/* Live Cooking or Finished Dish Result Banner above dock */}
        {(cookingState.active || cookingState.done) && (
          <div
            className={`pointer-events-auto mb-2 w-full max-w-[920px] rounded-xl border px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-lg ${
              cookingState.done
                ? 'border-emerald-500/45 bg-[#1D241F]/95'
                : 'border-amber-500/40 bg-[#231E18]/95'
            }`}
          >
            {cookingState.active ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Flame className="h-4 w-4 text-amber-400 shrink-0" />
                    <p className="truncate text-xs font-medium text-stone-100">
                      Menumis {cookingState.recipeName}...
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-amber-300 tabular-nums shrink-0">
                    {Math.round(cookingState.progress * 100)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-150"
                    style={{ width: `${Math.round(cookingState.progress * 100)}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ChefHat className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-stone-100">
                      Hasil Saji: {cookingState.recipeName}
                    </p>
                    {activeCookedRecipe && (
                      <p className="mt-0.5 text-[11px] text-stone-300 tabular-nums">
                        {activeCookedRecipe.cocok.length} bahan terselamatkan · {activeCookedRecipe.durasi} mnt · Disajikan di nampan
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activeCookedRecipe && (
                    <button
                      type="button"
                      onClick={() => handleCookRecipe(activeCookedRecipe)}
                      className="flex-1 sm:flex-none rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 transition-colors whitespace-nowrap"
                    >
                      Ulangi Masak
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClearPlated}
                    className="flex-1 sm:flex-none rounded-lg border border-stone-600 bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700 transition-colors whitespace-nowrap"
                  >
                    Bersihkan Piring
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dock Drawer Toggle Handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg rounded-b-md border border-stone-700/80 bg-[#211D1A]/95 px-3.5 py-1.5 sm:py-1 text-xs font-medium text-stone-200 hover:bg-stone-800 transition-colors shadow"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Buka Panel Dapur</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Sembunyikan Panel</span>
            </>
          )}
        </button>

        {/* Main Bottom Dock */}
        <section
          className={`pointer-events-auto w-full max-w-[920px] rounded-2xl border border-stone-700/80 bg-[#211D1A]/95 shadow-2xl transition-transform duration-200 ${
            dockCollapsed ? 'translate-y-[120%] pointer-events-none hidden' : 'translate-y-0'
          }`}
        >
          {/* Dock Tabs & Quick Summary */}
          <div className="flex items-center justify-between gap-2 border-b border-stone-800 px-3 py-2 sm:px-4 sm:py-2.5">
            <div className="no-scrollbar flex w-full lg:w-auto items-center gap-1 overflow-x-auto rounded-lg bg-stone-900/90 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('pantry')}
                className={`flex-1 sm:flex-none rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'pantry'
                    ? 'bg-stone-800 text-white'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <span className="sm:hidden">Bahan ({selectedIngredients.length})</span>
                <span className="hidden sm:inline">Bahan Kulkas ({selectedIngredients.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('recipes')}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'recipes'
                    ? 'bg-stone-800 text-white'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">Menu ({resepTerpilih.length})</span>
                <span className="hidden sm:inline">Menu Cepat ({resepTerpilih.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('shopping')}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'shopping'
                    ? 'bg-stone-800 text-white'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <ShoppingBasket className="h-3.5 w-3.5 shrink-0" />
                <span>Belanja ({belanjaGabungan.length})</span>
              </button>
            </div>

            <div className="hidden lg:flex items-center gap-2 text-xs text-stone-400 whitespace-nowrap shrink-0">
              <span>Klik kulkas atau bahan 3D langsung di layar</span>
            </div>
          </div>

          {/* Dock Body */}
          <div className="dock-scroll max-h-[34dvh] sm:max-h-[260px] overflow-y-auto p-3 sm:p-4">
            {notice && (
              <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-xs text-amber-200">
                {notice}
              </div>
            )}

            {activeTab === 'pantry' && (
              <div className="grid gap-3 sm:gap-4 md:grid-cols-[1.35fr_1fr]">
                <div>
                  <p className="mb-2 text-xs font-medium text-stone-300">
                    Klik bahan di dapur 3D atau pilih cepat di sini:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {BAHAN_POPULER.map((item) => {
                      const active = selectedIngredients.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            kitchenAudio.playTap(!active);
                            toggleIngredient(item.id);
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'border-emerald-500 bg-emerald-600/25 text-emerald-200'
                              : 'border-stone-700 bg-stone-800/70 text-stone-300 hover:border-stone-500 hover:text-white'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-3">
                  <div>
                    <label htmlFor="bahanInput" className="mb-1 block text-xs font-medium text-stone-300">
                      Daftar bahan sisa (pisahkan dengan koma)
                    </label>
                    <textarea
                      id="bahanInput"
                      rows={2}
                      value={rawInput}
                      onChange={(e) => setRawInput(e.target.value)}
                      placeholder="Contoh: telur, sawi putih, tahu, bawang putih, nasi"
                      className="w-full rounded-lg border border-stone-700 bg-stone-900/90 px-3 py-2 text-xs text-stone-100 placeholder-stone-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Target waktu masak"
                      value={maxDuration}
                      onChange={(e) => setMaxDuration(e.target.value as DurationFilter)}
                      className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-2 text-xs text-stone-200 focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="semua">Semua durasi</option>
                      <option value="15">≤ 15 menit</option>
                      <option value="25">≤ 25 menit</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleFindRecipes}
                      className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
                    >
                      Lihat Menu & Belanja
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'recipes' && (
              <div>
                {resepTerpilih.length === 0 ? (
                  <p className="py-6 text-center text-sm text-stone-400">
                    Belum ada bahan dipilih. Klik bahan di kulkas 3D atau tambah dari tab Bahan Kulkas.
                  </p>
                ) : (
                  <>
                    <p className="mb-3 text-xs text-stone-300 tabular-nums">
                      <strong className="text-emerald-400">{bahanTerpakaiCount}</strong> bahan sisa terpakai
                      <span className="mx-2 text-stone-600">·</span>
                      Perlu beli <strong className="text-amber-300">{belanjaGabungan.length}</strong> pelengkap tambahan
                    </p>
                    <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                      {resepTerpilih.map((item, idx) => (
                        <article
                          key={item.id}
                          className="flex flex-col justify-between rounded-xl border border-stone-700/80 bg-stone-900/80 p-3"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-stone-400 tabular-nums">
                              <span>Opsi {idx + 1}</span>
                              <span>{item.durasi} menit</span>
                            </div>
                            <h3 className="mt-1 font-display text-sm font-semibold text-stone-100 leading-snug">
                              {item.nama}
                            </h3>
                            <p className="mt-2 text-[11px] text-emerald-300">
                              Terpakai ({item.cocok.length}):{' '}
                              {item.cocok.length ? item.cocok.join(', ') : 'stok dasar'}
                            </p>
                            <p className="mt-1 text-[11px] text-amber-300">
                              Kurang:{' '}
                              {item.kurangSemua.length
                                ? item.kurangSemua.join(', ')
                                : 'lengkap!'}
                            </p>
                            <p className="mt-2 border-t border-stone-800 pt-2 text-[11px] leading-relaxed text-stone-400">
                              {item.langkah}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCookRecipe(item)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 transition-colors whitespace-nowrap"
                            >
                              <Flame className="h-3.5 w-3.5" />
                              <span>Masak</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePreviewDish(item)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-600 bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700 transition-colors whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Lihat Hasil</span>
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'shopping' && (
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-xs text-stone-300">
                    Hanya bahan pelengkap yang belum tersedia di dapurmu:
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyShopping}
                    disabled={belanjaGabungan.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Tersalin!' : 'Salin Daftar'}</span>
                  </button>
                </div>

                {belanjaGabungan.length === 0 ? (
                  <p className="py-4 text-sm text-emerald-300">
                    Semua bahan sudah lengkap di rumah, tidak perlu belanja tambahan.
                  </p>
                ) : (
                  <ul className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                    {belanjaGabungan.map((item) => {
                      const checked = Boolean(checkedShopping[item]);
                      return (
                        <li key={item}>
                          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-800 bg-stone-900/70 px-3 py-2 text-xs text-stone-200 hover:border-stone-600">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setCheckedShopping((prev) => ({
                                  ...prev,
                                  [item]: !prev[item],
                                }))
                              }
                              className="h-4 w-4 rounded border-stone-600 accent-emerald-500"
                            />
                            <span className={checked ? 'line-through text-stone-500' : ''}>
                              {item}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
