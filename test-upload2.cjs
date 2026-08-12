const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  const dummy = fs.readFileSync('dummy.pdf');
  const buf = Buffer.alloc(15 * 1024 * 1024);
  dummy.copy(buf); // Copy valid pdf header
  fs.writeFileSync('large-dummy.pdf', buf);

  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  
  await page.goto('http://localhost:3000/test-upload.html'); 
  
  const fileInput = await page.$('#file');
  if (fileInput) {
    await fileInput.uploadFile('large-dummy.pdf');
    await new Promise(r => setTimeout(r, 2000));
  } else {
    console.log('Could not find file input');
  }

  await browser.close();
})();
