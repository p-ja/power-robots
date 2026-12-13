import type { BoostKind } from '../sim/powerups';

// On-screen overlay drawn in HTML over the canvas: health bars, the power-up bar, the defeat counter, the victory text,
// the red screen and the "try again" button after a defeat. Styles live in index.html.

export interface HudState {
  /** Player's health, 0…1. */
  player: number;
  /** The active power-up and the share of its time left, 0…1; null = none. */
  boost: { kind: BoostKind; left: number } | null;
  /** How many enemies the player has defeated so far. */
  defeated: number;
  /** The enemy's bar: name, health 0…1 and where on screen it hangs (CSS px), or null when not shown. */
  enemy: { name: string; health: number; x: number; y: number } | null;
  /** Big text in the middle of the screen, or null. */
  banner: string | null;
  /** Red over the whole screen, 0…1 (defeat). */
  red: number;
  /** Red flash at the screen edges, 0…1 (the player was hit). */
  hurt: number;
  showRetry: boolean;
}

const BOOST_ICONS: Record<BoostKind, string> = { speed: '👟', strength: '💪', jump: '🦘' };

/** Colour of a health bar: green when full, yellow at half, red when nearly empty. */
export function healthColor(health: number): string {
  const h = Math.max(0, Math.min(1, health));
  return `hsl(${Math.round(h * 120)}, 85%, 50%)`;
}

export class Hud {
  private readonly playerFill: HTMLDivElement;
  private readonly boost: HTMLDivElement;
  private readonly boostIcon: HTMLDivElement;
  private readonly boostFill: HTMLDivElement;
  private readonly count: HTMLDivElement;
  private readonly enemy: HTMLDivElement;
  private readonly enemyName: HTMLDivElement;
  private readonly enemyFill: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly red: HTMLDivElement;
  private readonly hurt: HTMLDivElement;
  private readonly retry: HTMLButtonElement;

  constructor(onRetry: () => void) {
    const layer = div('hud');
    const top = div('hud-player');
    const bar = div('hud-player-bar', 'hud-bar');
    this.playerFill = div('', 'hud-fill');
    bar.append(this.playerFill);
    this.count = div('hud-count');
    top.append(bar, this.count);

    this.boost = div('hud-boost');
    this.boostIcon = div('hud-boost-icon');
    const boostBar = div('', 'hud-bar');
    this.boostFill = div('', 'hud-fill');
    boostBar.append(this.boostFill);
    this.boost.append(this.boostIcon, boostBar);

    this.enemy = div('hud-enemy');
    this.enemyName = div('hud-enemy-name');
    const ebar = div('', 'hud-bar');
    this.enemyFill = div('', 'hud-fill');
    ebar.append(this.enemyFill);
    this.enemy.append(this.enemyName, ebar);

    this.banner = div('hud-banner');
    this.red = div('hud-red');
    this.hurt = div('hud-hurt');
    this.retry = document.createElement('button');
    this.retry.id = 'hud-retry';
    this.retry.textContent = 'Jeszcze raz';
    this.retry.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      onRetry();
    });

    layer.append(this.hurt, this.red, top, this.boost, this.enemy, this.banner, this.retry);
    document.body.append(layer);
  }

  update(s: HudState): void {
    setBar(this.playerFill, s.player);
    this.boost.style.display = s.boost ? 'flex' : 'none';
    if (s.boost) {
      this.boostIcon.textContent = BOOST_ICONS[s.boost.kind];
      this.boostFill.style.width = `${Math.max(0, Math.min(1, s.boost.left)) * 100}%`;
    }
    this.count.textContent = `🐉 ${s.defeated}`;
    if (s.enemy) {
      this.enemy.style.display = 'block';
      this.enemy.style.transform = `translate(${s.enemy.x}px, ${s.enemy.y}px) translate(-50%, -100%)`;
      this.enemyName.textContent = s.enemy.name;
      setBar(this.enemyFill, s.enemy.health);
    } else {
      this.enemy.style.display = 'none';
    }
    this.banner.textContent = s.banner ?? '';
    this.banner.style.display = s.banner ? 'block' : 'none';
    this.red.style.opacity = String(s.red);
    this.hurt.style.opacity = String(s.hurt);
    this.retry.style.display = s.showRetry ? 'block' : 'none';
  }
}

function setBar(fill: HTMLDivElement, health: number): void {
  const h = Math.max(0, Math.min(1, health));
  fill.style.width = `${h * 100}%`;
  fill.style.background = healthColor(h);
}

function div(id: string, className = ''): HTMLDivElement {
  const d = document.createElement('div');
  if (id) d.id = id;
  if (className) d.className = className;
  return d;
}
