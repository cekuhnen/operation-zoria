import './faceGuard';
import { FaceLandmarker } from '@mediapipe/tasks-vision';
import loader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import binary from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import type { FaceNews } from './face';

/** Finds the face in camera pictures, beside the game, so that the picture of the game does not wait for it. */
const port = self as unknown as { postMessage(news: FaceNews): void; onmessage: ((e: MessageEvent<{ frame: ImageBitmap; time: number }>) => void) | null };
const whole = (url: string) => new URL(url, self.location.origin).href;

try {
  const finder = await FaceLandmarker.createFromOptions({ wasmLoaderPath: whole(loader), wasmBinaryPath: whole(binary) }, {
    // The graphics chip is busy with the game.
    baseOptions: { modelAssetPath: whole(`${import.meta.env.BASE_URL}face/face_landmarker.task`), delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true,
  });
  port.onmessage = ({ data: { frame, time } }) => {
    const from = performance.now();
    try {
      const matrix = finder.detectForVideo(frame, time).facialTransformationMatrixes[0]?.data ?? null;
      port.postMessage({ kind: 'face', matrix, time, took: performance.now() - from });
    } catch (e) { port.postMessage({ kind: 'failed', why: String(e) }); } finally { frame.close(); }
  };
  port.postMessage({ kind: 'ready' });
} catch (e) { port.postMessage({ kind: 'failed', why: String(e) }); }
