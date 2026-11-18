export function createCommands({ wm, dialogs, power, eggs, screensaver }) {
  const openWindow = (name) => () => wm.open(name);

  function play(game) {
    const playLinks = [...document.querySelectorAll('#previews a[data-browse]')];
    const playLink = playLinks.find((link) => link.dataset.browse.toLowerCase().includes(game)) || playLinks[0];
    if (playLink) return playLink.click();
    dialogs.msgbox({ title: 'Internet Explorer', icon: 'ic-error', html: '<p>There is no page to show right now.</p>' });
  }

  return {
    notepad: openWindow('log'),
    'log.txt': openWindow('log'),
    mspaint: openWindow('paint'),
    paint: openWindow('paint'),
    pbrush: openWindow('paint'),
    calc: openWindow('calc'),
    calculator: openWindow('calc'),
    cmd: openWindow('cmd'),
    command: openWindow('cmd'),
    mines: openWindow('mines'),
    winmine: openWindow('mines'),
    explorer: openWindow('projects'),
    projects: openWindow('projects'),
    taskmgr: openWindow('activity'),
    winmail: openWindow('mail'),
    mail: openWindow('mail'),
    control: openWindow('color'),
    welcome: openWindow('welcome'),
    recycle: openWindow('recycle'),
    winver: () => dialogs.about('chiikabu.moe', 'ic-welcome'),
    iexplore: () => play(''),
    isaac: () => play('isaac'),
    minecraft: () => play('minecraft'),
    scrnsave: () => screensaver.start(),
    ...Object.fromEntries(screensaver.scenes.map((scene) => [scene, () => screensaver.start(scene)])),
    bsod: eggs.blueScreen,
    logoff: power.logOff,
    shutdown: power.shutDown,
  };
}
