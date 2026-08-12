const fs = require('fs');

async function main() {
  const file = fs.readFileSync('test.pdf');
  const blob = new Blob([file], { type: 'application/pdf' });
  const formData = new FormData();
  formData.append('file', blob, 'test.pdf');

  try {
    const res = await fetch('http://localhost:3000/api/analyze-reference', {
      method: 'POST',
      body: formData,
    });
    
    console.log('Status:', res.status, res.statusText);
    console.log('Headers:', Object.fromEntries(res.headers.entries()));
    const text = await res.text();
    console.log('Body:', text.substring(0, 500));
  } catch (err) {
    console.error(err);
  }
}

main();
