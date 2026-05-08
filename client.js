import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { Upload } from 'tus-js-client';
import { fileURLToPath } from 'url';

let ACCESS_TOKEN;

const KEYCLOAK_URL = process.env.KEYCLOAK_URL;
const KEYCLOAK_CLIENT_ID = process.env.KEYCLOAK_CLIENT_ID;
const KEYCLOAK_CLIENT_SECRET = process.env.KEYCLOAK_CLIENT_SECRET;
const KEYCLOAK_USERNAME = process.env.KEYCLOAK_USERNAME;
const KEYCLOAK_PASSWORD = process.env.KEYCLOAK_PASSWORD;

const HOST = 'http://localhost:9090/ibb/api/emobasegenomicsservice';

const getAccessToken = async () => {
  const params = new URLSearchParams({
    grant_type: 'password',
    client_id: KEYCLOAK_CLIENT_ID,
    client_secret: KEYCLOAK_CLIENT_SECRET,
    username: KEYCLOAK_USERNAME,
    password: KEYCLOAK_PASSWORD,
  });

  const response = await axios.post(
    `${KEYCLOAK_URL}/protocol/openid-connect/token`,
    params
  );

  return response.data.access_token;
};

const VERSION_NAME =
  'Ptep_1.0' + '_' + new Date().toISOString().replace(/[:.]/g, '-');

const main = async () => {
  console.log('Authenticating with Keycloak...');
  ACCESS_TOKEN = await getAccessToken();
  console.log('Authentication successful.');

  await axios
    .post(
      `${HOST}/versions`,
      { name: VERSION_NAME },
      { headers: { Authorization: `Bearer ${ACCESS_TOKEN}` } }
    )
    .then((response) => {
      console.log('Version created successfully:');
      console.log(response.data);
    })
    .catch((error) => {
      console.error('Error creating version:');
      console.error(error);
      process.exit();
    });

  // Fix dirname in ES module
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  // Create a readable stream
  const FILE_NAMES = [
    'genomic.fna.gz',
    'protein.faa.gz',
    'rna.fna.gz',
    'genomic.gff.error.gz',
  ];

  for (const FILE_NAME of FILE_NAMES) {
    const isErrorFile = FILE_NAME.includes('.error');

    const filePath = path.join(__dirname, 'uploads', FILE_NAME);
    const file = fs.createReadStream(filePath);

    const FILE_TYPE = FILE_NAME.substring(
      0,
      FILE_NAME.length - (isErrorFile ? 9 : 3)
    );
    console.log('Uploading file:', FILE_NAME, FILE_TYPE);

    await uploadFile(filePath, FILE_TYPE).catch((error) => {
      console.error('Error uploading file:', FILE_NAME);
      console.error(error);
      process.exit();
    });
  }

  console.log('All files uploaded successfully.');

  let stopReuploading = false;

  while (true) {
    if (stopReuploading) {
      break;
    }
    console.log('Try to reupload correct genomic.gff.gz file...');

    for (const FILE_NAME of ['genomic.gff.gz']) {
      const isErrorFile = FILE_NAME.includes('.error');

      const filePath = path.join(__dirname, 'uploads', FILE_NAME);
      const file = fs.createReadStream(filePath);

      const FILE_TYPE = FILE_NAME.substring(
        0,
        FILE_NAME.length - (isErrorFile ? 9 : 3)
      );
      console.log('Uploading file:', FILE_NAME, FILE_TYPE);

      await uploadFile(filePath, FILE_TYPE)
        .then(() => {
          console.log('File reuploaded successfully:', FILE_NAME);
          stopReuploading = true;
        })
        .catch((error) => {
          console.error('Error uploading file:', FILE_NAME);
          console.error(error.response.data.error);
        });
    }

    await new Promise((resolve) => setTimeout(resolve, 5000));
  }

  console.log('Checking version status...');

  await axios
    .get(`${HOST}/versions/${VERSION_NAME}/detail`, {
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
    })
    .then((response) => {
      console.log('Version status:');
      console.log(response.data);
    })
    .catch((error) => {
      console.error('Error fetching version status:');
      console.error(error);
    });

  console.log('Release the version...');

  // Try release until successful
  let attemptCount = 0;
  let released = false;
  while (true) {
    if (released) {
      break;
    }

    attemptCount++;
    console.log(`Release attempt #${attemptCount}...`);

    await axios
      .post(
        `${HOST}/versions/${VERSION_NAME}/release`,
        {},
        { headers: { Authorization: `Bearer ${ACCESS_TOKEN}` } }
      )
      .then((response) => {
        console.log('Version released successfully:');
        console.log(response.data);

        released = true;
      })
      .catch((error) => {
        console.error('Error releasing version:');
        console.error(error.response.data.error);
      });

    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
};

const uploadFile = async (filePath, fileType) => {
  const file = fs.createReadStream(filePath);

  return new Promise((resolve, reject) => {
    const upload = new Upload(file, {
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      endpoint: `${HOST}/uploads`,
      chunkSize: 5 * 1024 * 1024, // 5 MB
      metadata: {
        fileName: path.basename(filePath),
        fileType,
        version: VERSION_NAME,
      },
      onError(error) {
        console.error('An error occurred:');
        console.error(error.response ? error.response.data.error : error);
        reject(error);
      },
      onProgress(bytesUploaded, bytesTotal) {
        const percentage = ((bytesUploaded / bytesTotal) * 100).toFixed(2);
        console.log(bytesUploaded, bytesTotal, `${percentage}%`);
      },
      onSuccess(payload) {
        const { lastResponse } = payload;
        console.log('Upload finished:', filePath, upload.url);
        resolve();
      },
    });

    upload.start();
  });
};

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exitCode = 1;
});
