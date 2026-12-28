// The model and runtime files of the camera, in fixed versions. scripts/get-camera-files.mjs downloads them into static/camera/
// and the page checks them again before it uses them. They are not in the repo.
// MediaPipe stays at 0.10.35 on purpose: from 1.0.0 on it reports its use to Google.
const MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/', MODELS = 'https://storage.googleapis.com/mediapipe-models/';
export const FILES = {
  face: [
    { as: 'code', name: 'mediapipe-0.10.35.mjs', from: MEDIAPIPE + 'vision_bundle.mjs', bytes: 136993, sha256: '55d7ab624fbb70dcc5adc4ae6d7ea9cfcb569139d3dbfbf2b1deafcb966bc0fe' },
    { as: 'wasmCode', name: 'mediapipe-0.10.35-wasm.js', from: MEDIAPIPE + 'wasm/vision_wasm_module_internal.js', bytes: 322082, sha256: '1f1d6215324a1fe62f6742d49a3db911170987ca18ad8c1b75f1a1c82acf2b44' },
    { as: 'wasm', name: 'mediapipe-0.10.35.wasm', from: MEDIAPIPE + 'wasm/vision_wasm_module_internal.wasm', bytes: 11153641, sha256: '617b8e0248dbd27e9d7ece4218004eae4cefb499196d1bb4fa0e3fef21708756' },
    { as: 'points', name: 'face_landmarker-1.task', from: MODELS + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task', bytes: 3758596, sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff' },
    { as: 'person', name: 'selfie_segmenter-1.tflite', from: MODELS + 'image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite', bytes: 249537, sha256: '191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b' },
  ],
};
export const LICENCES = [
  { name: 'mediapipe-LICENSE.txt', from: 'https://raw.githubusercontent.com/google-ai-edge/mediapipe/v0.10.35/LICENSE', bytes: 12331, sha256: '8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8' },
];
