import fs from 'fs';
import path from 'path';
import { Upload } from 'tus-js-client';
import { fileURLToPath } from 'url';

const ACCESS_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VybmFtZSI6ImxvdWxvdWRpIn0.xDl3GuKVz743m9Cmit_ME4dzr91bIaJiC-2ExUNwK0c';

const VERSION_NAME = 'v1.0.0';

const main = async () => {
  // await axios
  //   .post(
  //     'http://localhost:8000/api/versions',
  //     { name: VERSION_NAME },
  //     { headers: { Authorization: `Bearer ${ACCESS_TOKEN}` } }
  //   )
  //   .then((response) => {
  //     console.log('Version created successfully:');
  //     console.log(response.data);
  //   })
  //   .catch((error) => {
  //     console.error('Error creating version:');
  //     console.error(error);
  //     process.exit();
  //   });

  // Fix dirname in ES module
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  // Create a readable stream
  const FILE_NAMES = [
    // 'genomic.fna.gz',
    // 'protein.faa.gz',
    // 'rna.fna.gz',
    'genomic.gff.gz',
  ];

  for (const FILE_NAME of FILE_NAMES) {
    const filePath = path.join(__dirname, 'uploads', FILE_NAME);
    const file = fs.createReadStream(filePath);

    const FILE_TYPE = FILE_NAME.substring(0, FILE_NAME.length - 3);
    console.log('Uploading file:', FILE_NAME, FILE_TYPE);

    await new Promise((resolve, reject) => {
      const upload = new Upload(file, {
        headers: {
          Authorization: `Bearer ${ACCESS_TOKEN}`,
        },
        endpoint: 'http://localhost:8000/api/uploads',
        metadata: {
          fileName: FILE_NAME,
          fileType: FILE_TYPE,
          version: VERSION_NAME,
        },
        onError(error) {
          console.error('An error occurred:');
          console.error(error);
          reject(error);
        },
        onProgress(bytesUploaded, bytesTotal) {
          const percentage = ((bytesUploaded / bytesTotal) * 100).toFixed(2);
          console.log(bytesUploaded, bytesTotal, `${percentage}%`);
        },
        onSuccess(payload) {
          const { lastResponse } = payload;
          console.log('Upload finished:', FILE_NAME, upload.url);
          console.log('Job IDs', lastResponse.getHeader('X-Job-IDs'));
          resolve();
        },
      });

      upload.start();
    });
  }
};

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exitCode = 1;
});
