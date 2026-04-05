import fs from 'fs';
import path from 'path';
import { Upload } from 'tus-js-client';
import { fileURLToPath } from 'url';
import { ACCESS_TOKEN } from './config.js';

// Fix dirname in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create a readable stream
const FILE_NAME = 'genomic.gff.gz';

const filePath = path.join(__dirname, 'uploads', FILE_NAME);
const file = fs.createReadStream(filePath);

const upload = new Upload(file, {
  headers: {
    Authorization: `Bearer ${ACCESS_TOKEN}`,
  },
  endpoint: 'http://localhost:8000/api/uploads',
  metadata: {
    fileName: FILE_NAME,
    fileType: 'genomic.gff',
    version: 'v1.0.0',
  },
  onError(error) {
    console.error('An error occurred:');
    console.error(error);
    process.exitCode = 1;
  },
  onProgress(bytesUploaded, bytesTotal) {
    const percentage = ((bytesUploaded / bytesTotal) * 100).toFixed(2);
    console.log(bytesUploaded, bytesTotal, `${percentage}%`);
  },
  onSuccess(payload) {
    const { lastResponse } = payload;
    console.log('Upload finished:', upload.url);

    console.log('Job IDs', lastResponse.getHeader('X-Job-IDs'));
  },
});

upload.start();
