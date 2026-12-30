import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
const browser = await chromium.launch({channel:process.env.BROWSER || 'chrome'});
try {
  const page = await browser.newPage({offline:true, viewport: {width:1380,height:360}});
  await page.goto(pathToFileURL('proof/segments.svg').href);
  await page.screenshot({path:'output/playwright/segments.png'});
} finally { await browser.close(); }
