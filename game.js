'use strict';

const $ = selector => document.querySelector(selector);
const cards = [...$('#chapters').children];
const dialog = $('dialog');
const canvas = $('#canvas');
const screenName = () => document.body.dataset.screen;
let selected = 1;
let noticeTimer;
let audio;

// Short synthesized cues don't add any files to the download. Only unlock
// Web Audio from a user gesture, including a keyboard-only deployment.
function unlockAudio() {
	if (!window.AudioContext || $('#sound').ariaPressed === 'false') return;
	audio ??= new AudioContext();
	if (audio.state === 'suspended') audio.resume();
}
window.addEventListener('pointerup', unlockAudio, true);
window.addEventListener('keydown', unlockAudio, true);

function cue(start, end, duration, type = 'square') {
	if (!audio || $('#sound').ariaPressed === 'false') return;
	const osc = audio.createOscillator();
	const volume = audio.createGain();
	const now = audio.currentTime;
	osc.type = type;
	osc.frequency.setValueAtTime(start, now);
	osc.frequency.exponentialRampToValueAtTime(end, now + duration);
	volume.gain.setValueAtTime(.065, now);
	volume.gain.exponentialRampToValueAtTime(.0001, now + duration);
	osc.connect(volume).connect(audio.destination);
	osc.start();
	osc.stop(now + duration);
}

function select(index, mission) {
	if (index !== selected) cue(480, 720, .1);
	selected = index;
	cards.forEach((card, i) => card.ariaPressed = String(i === index));
	$('#mission').textContent = mission.replace(/^Dhul'gath\. /, '');
}

// Godot listens on the canvas. Once focus enters a modal (or another tab)
// it won't see keyup events, so release held keys before moving focus.
const heldKeys = new Map();
window.addEventListener('keydown', event => {
	if (event.repeat) return;
	if (event.target === canvas || (dialog.open && screenName() === 'game')) {
		heldKeys.set(event.code, event);
	}
}, true);
window.addEventListener('keyup', event => heldKeys.delete(event.code), true);

function showGuide() {
	if (dialog.open || screenName() === 'loading') return;
	releasePad();
	for (const event of heldKeys.values()) {
		canvas.dispatchEvent(new KeyboardEvent('keyup', {code: event.code, key: event.key, bubbles: true}));
	}
	heldKeys.clear();
	marine.command('pause', true);
	const playing = screenName() === 'game';
	$('#heading').textContent = playing ? 'Paused' : 'Controls';
	$('#resume').textContent = playing ? 'Resume' : 'Back';
	$('#leave').hidden = !playing;
	dialog.showModal();
}

function resume() {
	dialog.close();
	canvas.focus();
	marine.command('pause', false);
	// Allow lining up a direction before resuming, without replaying
	// one-shot actions or the key used to dismiss the dialog.
	for (const {code, key} of heldKeys.values()) {
		if (/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(code)) {
			canvas.dispatchEvent(new KeyboardEvent('keydown', {code, key, bubbles: true}));
		}
	}
}

const messages = {
	down: 'KIA · Redeploying',
	respawn: 'Back in action',
	checkpoint: 'Checkpoint secured',
	heavy_bolter: 'Heavy bolter · HB ammo',
	jump_pack: 'Jump pack',
	shroud: 'Shroud',
};

// web.gd installs command() and reports actual scene transitions, including
// controller input, automatic retries and returning from a cleared stage.
window.marine = {
	select,
	scene(name, index, mission) {
		releasePad();
		$('#notice').textContent = '';
		document.body.dataset.screen = name;
		if (name === 'menu') select(index, mission);
		$('#chapterName').textContent = cards[index].textContent;
		if (name === 'game') cue(120, 600, .45);
		canvas.focus();
	},
	pause() {
		if (dialog.open) resume();
		else showGuide();
	},
	effect(name) {
		if (name === 'fire') cue(190, 30, .11, 'sawtooth');
		if (name === 'grenade') cue(480, 80, .3);
		if (name === 'hit') {
			cue(100, 20, .32, 'sawtooth');
			$('#stage').animate([{ boxShadow: '0 0 30px #ff3232' }, { boxShadow: 'none' }], 230);
		}
		if (!Object.hasOwn(messages, name)) return;
		if (name !== 'down') cue(620, 1280, .25);
		clearTimeout(noticeTimer);
		$('#notice').textContent = messages[name];
		noticeTimer = setTimeout(() => $('#notice').textContent = '', 1150);
	},
};

cards.forEach((card, index) => {
	card.onclick = () => {
		marine.command('chapter', index);
		canvas.focus();
	};
});
$('#deploy').onclick = () => {
	canvas.focus();
	marine.command('deploy');
};
$('#guide').onclick = $('#pause').onclick = showGuide;
$('#resume').onclick = resume;
dialog.oncancel = event => {
	event.preventDefault();
	resume();
};
$('#leave').onclick = () => {
	dialog.close();
	marine.command('menu');
};
function toggleSound() {
	$('#sound').ariaPressed = String($('#sound').ariaPressed !== 'true');
	$('#audio').checked = $('#sound').ariaPressed === 'true';
	unlockAudio();
	cue(360, 720, .2);
	if (!dialog.open) canvas.focus();
}
$('#sound').onclick = $('#audio').onchange = toggleSound;
$('#full').hidden = !document.fullscreenEnabled;
$('#full').onclick = async () => {
	if (document.fullscreenElement) await document.exitFullscreen();
	else await document.documentElement.requestFullscreen();
	canvas.focus();
};

window.addEventListener('keydown', event => {
	if (event.ctrlKey || event.altKey || event.metaKey) return;
	if (event.code === 'Escape' || event.code === 'KeyP') {
		event.preventDefault();
		event.stopPropagation();
		if (!event.repeat && (dialog.open || screenName() === 'game')) marine.pause();
	}
}, true);
function autoPause() {
	if (screenName() === 'game' && !dialog.open) showGuide();
	heldKeys.clear();
}
window.addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => {
	if (document.hidden) autoPause();
});

// Pointer capture allows sliding through diagonals while holding fire or
// jumping with another finger. Release on cancellation as well as pointerup.
const stick = $('#stick');
const directions = ['aim_up', 'move_right', 'aim_down', 'move_left'];
const held = new Set();
let stickPointer;
function setAction(action, pressed) {
	if (held.has(action) === pressed) return;
	if (pressed) held.add(action);
	else held.delete(action);
	marine.command(pressed ? 'press' : 'release', action);
	$(`[data-action="${action}"]`)?.classList.toggle('active', pressed);
}
function resetStick() {
	stickPointer = undefined;
	$('#stick div').style.transform = '';
	directions.forEach(action => setAction(action, false));
}
function releasePad() {
	resetStick();
	for (const action of held) setAction(action, false);
}
function steer(event) {
	if (event.pointerId !== stickPointer) return;
	const { left, top, width } = stick.getBoundingClientRect();
	const x = (event.clientX - left) / width - .5;
	const y = (event.clientY - top) / width - .5;
	const scale = Math.max(.32, Math.hypot(x, y));
	$('#stick div').style.transform = `translate(${x / scale * 88}%, ${y / scale * 88}%)`;
	[-y, x, y, -x].forEach((amount, i) => setAction(directions[i], amount / scale > .38));
}
stick.onpointerdown = event => {
	if (stickPointer !== undefined) return;
	stickPointer = event.pointerId;
	stick.setPointerCapture(stickPointer);
	steer(event);
};
stick.onpointermove = steer;
stick.onlostpointercapture = resetStick;
for (const button of $('#actions').children) {
	button.onpointerdown = event => {
		event.preventDefault();
		button.setPointerCapture(event.pointerId);
		setAction(button.dataset.action, true);
	};
	button.onlostpointercapture = () => setAction(button.dataset.action, false);
}
$('#pad').oncontextmenu = event => event.preventDefault();
$('#touch').checked = matchMedia('(any-pointer: coarse)').matches;
$('#touch').onchange = () => document.body.classList.toggle('touch', $('#touch').checked);
$('#touch').onchange();

async function start() {
	const missing = Engine.getMissingFeatures({ threads: false });
	if (missing.length) throw new Error(`Browser support required: ${missing.join(', ')}`);
	const engine = new Engine({
		executable: 'index',
		canvasResizePolicy: 0,
		ensureCrossOriginIsolationHeaders: false,
		fileSizes: { 'index.pck': 183960, 'index.wasm': 39514754 },
		onProgress(current, total) {
			if (!total) return;
			$('progress').max = total;
			$('progress').value = current;
		},
	});
	const config = new TextEncoder().encode('[autoload]\nWeb="*res://web.gd"\n');
	await Promise.all([
		engine.preloadFile(config, '/override.cfg'),
		engine.preloadFile('web.gd', '/web.gd'),
		engine.preloadFile('dusk.png', '/dusk.png'),
	]);
	await engine.startGame();
	if (!marine.command) throw new Error('The web controls could not start. Reload the mission.');
}
start().catch(error => {
	console.error(error);
	$('#status').textContent = error.message || 'Unable to load the mission.';
	$('progress').hidden = true;
	$('#retry').hidden = false;
	$('#retry').onclick = () => location.reload();
});
