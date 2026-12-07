// The background worker that builds worlds while the page stays responsive (see prebuild.js).
import { runGeoJob, transferables } from './geojob.js';

self.onmessage = (e) => {
  const { id, job } = e.data;
  try {
    const out = runGeoJob(job);
    self.postMessage({ id, out }, transferables(out));
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
