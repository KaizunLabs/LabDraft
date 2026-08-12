const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  if (!fs.existsSync('dummy.pdf')) {
    fs.writeFileSync('dummy.pdf', Buffer.alloc(10 * 1024));
  }
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  page.on('response', async (response) => {
    if (response.url().includes('analyze-reference')) {
      console.log('Request URL:', response.url());
      console.log('HTTP method:', response.request().method());
      console.log('HTTP status:', response.status());
      console.log('Content-Type:', response.headers()['content-type']);
      const body = await response.text();
      console.log('Response body starts with:', body.substring(0, 100));
    }
  });

  await page.goto('http://localhost:3000/engineering/single'); 
  
  // Wait for the file input
  const fileInput = await page.$('input[type=file]');
  if (fileInput) {
    await fileInput.uploadFile('dummy.pdf');
    await new Promise(r => setTimeout(r, 2000));
  } else {
    console.log('Could not find file input');
  }

  await browser.close();
})();
