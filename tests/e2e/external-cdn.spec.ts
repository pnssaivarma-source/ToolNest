import { expect, test } from '@playwright/test';

const UPSTREAM_MODNET_MODEL_URL =
  'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx';
const TESSERACT_ENG_URL =
  'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz';

test.describe('External Model & OCR CDN Availability @live-cdn', () => {
  test('verifies upstream MODNet ONNX model and Tesseract English traineddata CDNs are reachable', async ({
    request,
  }) => {
    const modnetRes = await request.head(UPSTREAM_MODNET_MODEL_URL, { timeout: 20000 });
    expect(modnetRes.status(), 'Hugging Face MODNet model should return HTTP 2xx/3xx').toBeLessThan(400);

    const tessRes = await request.head(TESSERACT_ENG_URL, { timeout: 20000 });
    expect(tessRes.status(), 'jsDelivr Tesseract traineddata should return HTTP 2xx/3xx').toBeLessThan(400);
  });
});
