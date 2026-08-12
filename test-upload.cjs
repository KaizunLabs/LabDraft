const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  if (!fs.existsSync('dummy.pdf')) {
    fs.writeFileSync('dummy.pdf', Buffer.alloc(10 * 1024));
  }
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  
  await page.goto('http://localhost:3000/test-upload.html'); 
  
  const fileInput = await page.$('#file');
  if (fileInput) {
    await fileInput.uploadFile('dummy.pdf');
    await new Promise(r => setTimeout(r, 2000));
  } else {
    console.log('Could not find file input');
  }

  await browser.close();
})();
