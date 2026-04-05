import axios from 'axios';
import { ACCESS_TOKEN } from './config.js';

axios
  .post(
    'http://localhost:8000/api/versions',
    { name: 'v1.0.0' },
    { headers: { Authorization: `Bearer ${ACCESS_TOKEN}` } }
  )
  .then((response) => {
    console.log(response.data);
  })
  .catch((error) => {
    console.error(error);
  });

export { ACCESS_TOKEN };
