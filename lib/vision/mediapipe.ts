import type {
  FaceLandmarker,
  GestureRecognizer,

} from '@mediapipe/tasks-vision'

type Fileset = Awaited<ReturnType<typeof import('@mediapipe/tasks-vision').FilesetResolver.forVisionTasks>>

const WASM_PATH = '/mediapipe/wasm'
const GESTURE_MODEL = '/mediapipe/models/gesture_recognizer.task'
const FACE_MODEL = '/mediapipe/models/face_landmarker.task'

let filesetPromise: Promise<Fileset> | null = null

async function getFileset(): Promise<Fileset> {
  if (!filesetPromise) {
    filesetPromise = import('@mediapipe/tasks-vision')
      .then(({ FilesetResolver }) => FilesetResolver.forVisionTasks(WASM_PATH))
      .catch((error) => {
        filesetPromise = null
        throw error
      })
  }
  return filesetPromise
}

async function withDelegateFallback<T>(
  create: (delegate: 'GPU' | 'CPU') => Promise<T>,
): Promise<T> {
  try {
    return await create('GPU')
  } catch (gpuError) {
    console.warn('[photo-booth] GPU delegate unavailable, falling back to CPU', gpuError)
    return create('CPU')
  }
}

export async function createGestureRecognizer(): Promise<GestureRecognizer> {
  const [{ GestureRecognizer }, fileset] = await Promise.all([
    import('@mediapipe/tasks-vision'),
    getFileset(),
  ])
  return withDelegateFallback((delegate) =>
    GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: GESTURE_MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    }),
  )
}

export async function createFaceLandmarker(): Promise<FaceLandmarker> {
  const [{ FaceLandmarker }, fileset] = await Promise.all([
    import('@mediapipe/tasks-vision'),
    getFileset(),
  ])
  return withDelegateFallback((delegate) =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: 0.3,
      minFacePresenceConfidence: 0.3,
      minTrackingConfidence: 0.5,
    }),
  )
}
