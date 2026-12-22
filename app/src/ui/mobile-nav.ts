/**
 * Phone navigation (max-width 860 px): a fixed bottom bar with the everyday tabs and a "More" sheet with every other one.
 * The sheet is a native modal <dialog> (focus trap, Esc and inert background come with it); mobile.css animates it.
 */
import { t } from '../i18n';
import type { Key } from '../i18n';
import { SCREENS, SECTIONS, screenVisible, sectionOf, type ScreenDef } from '../screens/registry';
import { escapeHtml } from './dom';
import { icon } from './icons';

type Mode = 'basic' | 'expert';

const link = (sc: ScreenDef, label: string, size: number): string =>
  `<a href="#${sc.id}" data-route="${sc.id}" data-needs-fc="${sc.requiresConnection}">${icon(sc.icon, size)}<span>${escapeHtml(label)}</span><b class="badge" hidden></b></a>`;

export function tabBarHtml(): string {
  const main = SCREENS.filter((sc) => sc.simple && sc.nav !== false);
  return `<nav class="m-tabs" aria-label="${escapeHtml(t('shell.tabsAria'))}">
    <span class="m-ind" aria-hidden="true"></span>
    ${main.map((sc) => link(sc, t(sc.simple!), 22)).join('')}
    <button type="button" data-act="drawer" data-m-ai>${icon('chat', 22)}<span>${t('simple.nav.assistant')}</span></button>
    <button type="button" data-act="more" aria-haspopup="dialog">${icon('more', 22)}<span>${t('simple.nav.more')}</span><b class="badge" hidden></b></button>
  </nav>`;
}

/** Everything the bottom bar leaves out: the same tabs and groups as the desktop sidebar, then search, mode and settings. */
export function sheetHtml(mode: Mode): string {
  const rest = SCREENS.filter((sc) => !sc.simple && sc.nav !== false && screenVisible(sc, mode));
  const group = (head: string, list: ScreenDef[], label: (sc: ScreenDef) => string) =>
    list.length ? `<h3>${escapeHtml(head)}</h3><div class="m-list">${list.map((sc) => link(sc, label(sc), 20)).join('')}</div>` : '';
  const groups =
    mode === 'basic'
      ? group(t('simple.nav.setupHead'), rest.filter((sc) => sc.beginner === 'setup'), (sc) => t(`simple.nav.tab_${sc.id.replace('-', '_')}` as Key)) +
        group(t('nav.tools'), rest.filter((sc) => sc.beginner === 'tools'), (sc) => t(sc.titleKey))
      : SECTIONS.map((sec) => group(t(`nav.${sec}` as Key), rest.filter((sc) => sectionOf(sc.id) === sec), (sc) => t(sc.titleKey))).join('');
  return `<div class="m-grab"><i aria-hidden="true"></i></div>
    <div class="m-scroll">
      <button type="button" class="m-search" data-act="search">${icon('search', 18)}${t('simple.nav.search')}</button>
      ${groups}
      <div class="m-foot">
        <button type="button" class="w-expert" role="switch" aria-checked="${mode === 'expert'}" data-act="expert"><span>${t('simple.nav.expert')} <small>${t('simple.nav.expertHint')}</small></span><span class="w-toggle" aria-hidden="true"></span></button>
        <a href="#ustawienia" data-route="ustawienia">${icon('settings', 20)}<span>${t('simple.nav.settings')}</span></a>
      </div>
    </div>`;
}

/** Slides the pill behind the active tab; tabs from the sheet light up "More". */
export function markTab(bar: HTMLElement, route: string): void {
  const items = [...bar.querySelectorAll<HTMLElement>('a, button')];
  const own = items.findIndex((el) => el.dataset.route === route);
  const at = own < 0 ? items.length - 1 : own;
  items.forEach((el, i) => el.classList.toggle('on', i === at));
  const ind = bar.querySelector<HTMLElement>('.m-ind');
  if (!ind) return;
  ind.style.transform = `translateX(${at * 100}%)`;
  // the first placement does not animate
  if (!ind.classList.contains('ready')) requestAnimationFrame(() => ind.classList.add('ready'));
}

/** Closes the sheet on a backdrop tap and on a downward drag or flick of its handle. */
export function bindSheet(sheet: HTMLDialogElement): void {
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || (e.target as HTMLElement).closest('a')) sheet.close();
  });

  let from: { id: number; y: number; at: number } | null = null;
  const end = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id) return;
    const dy = e.clientY - from.y;
    const speed = dy / Math.max(1, e.timeStamp - from.at);
    from = null;
    // back to the CSS transition: it continues from where the finger left the sheet
    sheet.classList.remove('dragging');
    sheet.style.transform = '';
    if (e.type === 'pointerup' && (dy > sheet.offsetHeight * 0.3 || (dy > 12 && speed > 0.4))) sheet.close();
  };
  sheet.addEventListener('pointerdown', (e) => {
    const grab = (e.target as HTMLElement).closest<HTMLElement>('.m-grab');
    if (!grab || from) return;
    from = { id: e.pointerId, y: e.clientY, at: e.timeStamp };
    grab.setPointerCapture(e.pointerId);
    sheet.classList.add('dragging');
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id) return;
    const dy = e.clientY - from.y;
    sheet.style.transform = `translateY(${dy > 0 ? dy : 0}px)`;
  });
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
}
