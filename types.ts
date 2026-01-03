
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {Video} from '@google/genai';

export enum AppState {
  IDLE,
  LOADING,
  SUCCESS,
  ERROR,
}

export enum VeoModel {
  VEO_FAST = 'veo-3.1-fast-generate-preview',
  VEO = 'veo-3.1-generate-preview',
}

export enum AspectRatio {
  LANDSCAPE = '16:9',
  PORTRAIT = '9:16',
}

export enum Resolution {
  P720 = '720p',
  P1080 = '1080p',
}

export enum GenerationMode {
  TEXT_TO_VIDEO = '文字生成视频',
  FRAMES_TO_VIDEO = '首尾帧生成视频',
  REFERENCES_TO_VIDEO = '参考图生成视频',
  EXTEND_VIDEO = '延伸视频',
  AVATAR = '口播数字人',
}

export enum AvatarGender {
  MALE = '男声/男士',
  FEMALE = '女声/女士',
}

export interface ImageFile {
  file: File;
  base64: string;
}

export interface VideoFile {
  file: File;
  base64: string;
}

export interface GenerateVideoParams {
  prompt: string;
  script?: string; // 新增：专门的口播脚本字段
  model: VeoModel;
  aspectRatio: AspectRatio;
  resolution: Resolution;
  mode: GenerationMode;
  gender?: AvatarGender;
  startFrame?: ImageFile | null;
  endFrame?: ImageFile | null;
  referenceImages?: ImageFile[];
  styleImage?: ImageFile | null;
  inputVideo?: VideoFile | null;
  inputVideoObject?: Video | null;
  duration?: number;
  batchCount?: number;
  isLooping?: boolean;
}

export interface GenerationResult {
  objectUrl: string;
  blob: Blob;
  video: Video;
}
