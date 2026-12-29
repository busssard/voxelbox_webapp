// The model and runtime files of the camera, in fixed versions. scripts/get-camera-files.mjs downloads them into static/camera/
// and the page checks them again before it uses them. They are not in the repo.
// MediaPipe stays at 0.10.35 on purpose: from 1.0.0 on it reports its use to Google.
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/', DEPTH = 'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/';
const MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/', MODELS = 'https://storage.googleapis.com/mediapipe-models/';
const MEDIAPIPE_FILES = [
  { as: 'code', name: 'mediapipe-0.10.35.mjs', from: MEDIAPIPE + 'vision_bundle.mjs', bytes: 136993, sha256: '55d7ab624fbb70dcc5adc4ae6d7ea9cfcb569139d3dbfbf2b1deafcb966bc0fe' },
  { as: 'wasmCode', name: 'mediapipe-0.10.35-wasm.js', from: MEDIAPIPE + 'wasm/vision_wasm_module_internal.js', bytes: 322082, sha256: '1f1d6215324a1fe62f6742d49a3db911170987ca18ad8c1b75f1a1c82acf2b44' },
  { as: 'wasm', name: 'mediapipe-0.10.35.wasm', from: MEDIAPIPE + 'wasm/vision_wasm_module_internal.wasm', bytes: 11153641, sha256: '617b8e0248dbd27e9d7ece4218004eae4cefb499196d1bb4fa0e3fef21708756' },
];
export const FILES = {
  face: [
    ...MEDIAPIPE_FILES,
    { as: 'points', name: 'face_landmarker-1.task', from: MODELS + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task', bytes: 3758596, sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff' },
    { as: 'person', name: 'selfie_segmenter-1.tflite', from: MODELS + 'image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite', bytes: 249537, sha256: '191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b' },
  ],
  body: [
    ...MEDIAPIPE_FILES,
    { as: 'points', name: 'pose_landmarker_lite-1.task', from: MODELS + 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task', bytes: 5777746, sha256: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a' },
  ],
  near: [
    { as: 'code', name: 'onnxruntime-1.31.1.mjs', from: ORT + 'ort.webgpu.min.mjs', bytes: 70742, sha256: '329cd956772397a1aedd668e911195d39afefb182f6fc14aafa4f08ac8d8f379' },
    { as: 'wasmCode', name: 'onnxruntime-1.31.1-wasm.mjs', from: ORT + 'ort-wasm-simd-threaded.asyncify.mjs', bytes: 53457, sha256: '59cf781530e1a16df2a291d78798e3ec1152467edaec402d6f9599d85047c302' },
    { as: 'wasm', name: 'onnxruntime-1.31.1.wasm', from: ORT + 'ort-wasm-simd-threaded.asyncify.wasm', bytes: 28747738, sha256: 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec' },
  ],
  nearHalf: [{ as: 'model', name: 'depth-anything-v2-small-q4f16.onnx', from: DEPTH + 'model_q4f16.onnx', bytes: 19126267, sha256: 'eca72971aea64216d767c70c534160de53b5435b588d362bac6dbd5a73f9bf1e' }],
  nearFull: [{ as: 'model', name: 'depth-anything-v2-small-q4.onnx', from: DEPTH + 'model_q4.onnx', bytes: 27404416, sha256: '5d55b02762e1907589158af3e366bd61ddf648155852a07bbf5e3a074639fcf8' }],
};
export const LICENCES = [
  { name: 'mediapipe-LICENSE.txt', from: 'https://raw.githubusercontent.com/google-ai-edge/mediapipe/v0.10.35/LICENSE', bytes: 12331, sha256: '8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8' }, // Depth Anything V2 Small has the same licence, Apache 2.0
  { name: 'onnxruntime-LICENSE.txt', from: 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/LICENSE', bytes: 1073, sha256: '2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c' },
];
