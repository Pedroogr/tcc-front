import type {
  PersonPose,
  PoseKeypoint,
  RaisedHandSide,
} from './pose-types';

export const MIN_KEYPOINT_CONFIDENCE = 0.35;
export const MIN_PERSON_CONFIDENCE = 0.25;
export const MIN_BOX_WIDTH = 45;
export const MIN_BOX_HEIGHT = 90;
export const MAX_WRIST_BELOW_SHOULDER_RATIO = 0.1;
export const MIN_FOREARM_RISE_RATIO = 0.03;
export const MIN_WRIST_ABOVE_SHOULDER_RATIO = 0.03;
export const MIN_FOREARM_SLOPE = 0.25;
/** Face width estimates when the ears are not both reliable. */
export const FACE_WIDTH_PER_SHOULDER_WIDTH = 0.4;
export const FACE_WIDTH_PER_PERSON_HEIGHT = 0.12;
/** Wrist within this many face widths of the head centre counts as "on the face". */
export const FACE_ZONE_HALF_WIDTH = 0.9;
/** The face zone starts this many face widths above the eye line. */
export const FACE_ZONE_ABOVE_EYES = 0.5;

const NOSE = 0;
const LEFT_EYE = 1;
const RIGHT_EYE = 2;
const LEFT_EAR = 3;
const RIGHT_EAR = 4;
const LEFT_SHOULDER = 5;
const RIGHT_SHOULDER = 6;
const LEFT_ELBOW = 7;
const RIGHT_ELBOW = 8;
const LEFT_WRIST = 9;
const RIGHT_WRIST = 10;
const LEFT_HIP = 11;
const RIGHT_HIP = 12;

function isReliable(point: PoseKeypoint | undefined) {
  return Boolean(point && point.confidence >= MIN_KEYPOINT_CONFIDENCE);
}

export function isValidPerson(person: PersonPose) {
  const width = person.box.x2 - person.box.x1;
  const height = person.box.y2 - person.box.y1;
  if (width < MIN_BOX_WIDTH || height < MIN_BOX_HEIGHT) {
    return false;
  }

  const { keypoints } = person;
  const leftShoulder = isReliable(keypoints[LEFT_SHOULDER]);
  const rightShoulder = isReliable(keypoints[RIGHT_SHOULDER]);
  if (!leftShoulder && !rightShoulder) {
    return false;
  }

  const hasHead = [NOSE, LEFT_EYE, RIGHT_EYE, LEFT_EAR, RIGHT_EAR].some(
    (index) => isReliable(keypoints[index]),
  );
  if (hasHead || (leftShoulder && rightShoulder)) {
    return true;
  }

  const reliableCount = keypoints.filter(isReliable).length;
  const hasHip = isReliable(keypoints[LEFT_HIP]) || isReliable(keypoints[RIGHT_HIP]);
  return (hasHip && reliableCount >= 4) || reliableCount >= 6;
}

function estimateFaceWidth(person: PersonPose) {
  const { keypoints } = person;
  const leftEar = keypoints[LEFT_EAR];
  const rightEar = keypoints[RIGHT_EAR];
  if (isReliable(leftEar) && isReliable(rightEar)) {
    const earDistance = Math.abs(leftEar.x - rightEar.x);
    if (earDistance > 0) return earDistance;
  }
  const leftShoulder = keypoints[LEFT_SHOULDER];
  const rightShoulder = keypoints[RIGHT_SHOULDER];
  if (isReliable(leftShoulder) && isReliable(rightShoulder)) {
    const shoulderWidth = Math.abs(leftShoulder.x - rightShoulder.x);
    if (shoulderWidth > 0) return shoulderWidth * FACE_WIDTH_PER_SHOULDER_WIDTH;
  }
  return Math.max(1, person.box.y2 - person.box.y1) * FACE_WIDTH_PER_PERSON_HEIGHT;
}

/**
 * A wrist resting on the face (scratching, hand on chin) satisfies the
 * forearm rule but is not a bid. Only applies when the face is visible.
 */
function isWristOnFace(person: PersonPose, wrist: PoseKeypoint) {
  const facePoints = [NOSE, LEFT_EYE, RIGHT_EYE]
    .map((index) => person.keypoints[index])
    .filter(isReliable);
  if (facePoints.length === 0) return false;

  const faceWidth = estimateFaceWidth(person);
  const faceCenterX =
    facePoints.reduce((sum, point) => sum + point.x, 0) / facePoints.length;
  const eyeLineY = Math.min(...facePoints.map((point) => point.y));
  const nearFaceHorizontally =
    Math.abs(wrist.x - faceCenterX) <= faceWidth * FACE_ZONE_HALF_WIDTH;
  const belowForehead = wrist.y >= eyeLineY - faceWidth * FACE_ZONE_ABOVE_EYES;
  return nearFaceHorizontally && belowForehead;
}

function isSideRaised(
  person: PersonPose,
  shoulderIndex: number,
  elbowIndex: number,
  wristIndex: number,
) {
  const { keypoints } = person;
  const shoulder = keypoints[shoulderIndex];
  const elbow = keypoints[elbowIndex];
  const wrist = keypoints[wristIndex];
  if (!isReliable(shoulder) || !isReliable(wrist)) {
    return false;
  }
  if (isWristOnFace(person, wrist)) {
    return false;
  }

  const personHeight = Math.max(1, person.box.y2 - person.box.y1);
  if (!isReliable(elbow)) {
    return wrist.y <= shoulder.y - personHeight * MIN_WRIST_ABOVE_SHOULDER_RATIO;
  }

  const wristNearOrAboveShoulder =
    wrist.y <= shoulder.y + personHeight * MAX_WRIST_BELOW_SHOULDER_RATIO;
  const forearmRise = elbow.y - wrist.y;
  const forearmRun = Math.abs(elbow.x - wrist.x);
  const forearmPointsUp =
    forearmRise >= personHeight * MIN_FOREARM_RISE_RATIO &&
    forearmRise >= forearmRun * MIN_FOREARM_SLOPE;
  return wristNearOrAboveShoulder && forearmPointsUp;
}

export function getRaisedHandSide(person: PersonPose): RaisedHandSide {
  const left = isSideRaised(
    person,
    LEFT_SHOULDER,
    LEFT_ELBOW,
    LEFT_WRIST,
  );
  const right = isSideRaised(
    person,
    RIGHT_SHOULDER,
    RIGHT_ELBOW,
    RIGHT_WRIST,
  );

  if (left && right) return 'both';
  if (left) return 'left';
  if (right) return 'right';
  return null;
}
