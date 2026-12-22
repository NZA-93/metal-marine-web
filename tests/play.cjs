// Run against the static server (see README). No Godot editor required.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function play(browser, mobile) {
	const page = await browser.newPage({
		viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 720},
		hasTouch: mobile,
	});
	const errors = [];
	page.on('console', msg => {
		if (msg.type() === 'error') errors.push(msg.text());
	});
	page.on('pageerror', error => errors.push(error.message));
	page.setDefaultTimeout(6000);
	const screen = name => page.waitForSelector(`body[data-screen="${name}"]`, {state: 'attached'});
	try {
		await page.goto('http://127.0.0.1:8090/');
		await screen('menu');
		assert.equal(await page.locator('#chapters [aria-pressed=true]').innerText(), 'ULTRAMARINES');
		await page.evaluate(() => {
			window.events = [];
			const original = marine.effect;
			marine.effect = name => { events.push(name); original(name); };
		});
		if (mobile) {
			await page.locator('#chapters button').last().tap();
			await page.tap('#deploy');
			await screen('game');
			await page.tap('[data-action=fire]');
		} else {
			await page.keyboard.press('ArrowLeft');
			await page.waitForSelector('#chapters button:first-child[aria-pressed=true]');
			await page.keyboard.press('Enter');
			await screen('game');
			await page.keyboard.down('x');
		}
		await page.waitForFunction(() => events.includes('fire'));
		if (!mobile) await page.keyboard.down('ArrowRight');
		if (mobile) await page.tap('#pause');
		else await page.keyboard.press('Escape');
		await page.waitForSelector('dialog[open]');
		await page.keyboard.up('x');
		await page.keyboard.up('ArrowRight');
		await page.evaluate(() => { events.length = 0; });
		await page.click('#resume');
		await screen('game');
		// Wait several bolter cooldowns: releasing X in the modal must stop fire.
		await page.waitForTimeout(600);
		assert.equal(await page.evaluate(() => events.includes('fire')), false);
		await page.keyboard.down('x');
		await page.waitForFunction(() => events.includes('fire'));
		await page.evaluate(() => window.dispatchEvent(new Event('blur')));
		await page.keyboard.up('x');
		await page.click('#leave');
		await screen('menu');
		if (mobile) await page.setViewportSize({width: 844, height: 390});
		await page.click('#guide');
		assert.equal(await page.isVisible('#leave'), false);
		await page.keyboard.press('Escape');
		await page.waitForSelector('dialog', {state:'hidden'});
		assert.deepEqual(errors, []);
	} finally {
		console.log(mobile ? 'Touch' : 'Keyboard', errors.slice(0, 6));
		await page.close();
	}
}

(async () => {
	const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
	try {
		await play(browser, false);
		await play(browser, true);
	} finally {
		await browser.close();
	}
})();
