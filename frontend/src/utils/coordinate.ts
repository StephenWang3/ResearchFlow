import { NormalizedCoordinates } from '../types';

// 归一化坐标范围: 0-1
// 屏幕/页面坐标 -> 归一化坐标

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

// 屏幕坐标 -> 归一化坐标 (用于高亮、矩形)
export function screenToNormalizedRect(
  screenRect: ScreenRect,
  pageWidth: number,
  pageHeight: number
): NormalizedCoordinates {
  return {
    rects: [
      {
        x1: Math.max(0, Math.min(1, screenRect.x / pageWidth)),
        y1: Math.max(0, Math.min(1, screenRect.y / pageHeight)),
        x2: Math.max(0, Math.min(1, (screenRect.x + screenRect.width) / pageWidth)),
        y2: Math.max(0, Math.min(1, (screenRect.y + screenRect.height) / pageHeight)),
      },
    ],
  };
}

// 归一化坐标 -> 屏幕坐标
export function normalizedToScreenRect(
  coords: NormalizedCoordinates,
  pageWidth: number,
  pageHeight: number
): ScreenRect | null {
  if (!coords.rects || coords.rects.length === 0) return null;

  const rect = coords.rects[0];
  return {
    x: rect.x1 * pageWidth,
    y: rect.y1 * pageHeight,
    width: (rect.x2 - rect.x1) * pageWidth,
    height: (rect.y2 - rect.y1) * pageHeight,
  };
}

// 单点坐标 -> 归一化坐标 (用于文本批注)
export function screenToNormalizedPoint(
  point: ScreenPoint,
  pageWidth: number,
  pageHeight: number
): NormalizedCoordinates {
  return {
    x: Math.max(0, Math.min(1, point.x / pageWidth)),
    y: Math.max(0, Math.min(1, point.y / pageHeight)),
  };
}

// 归一化坐标 -> 屏幕坐标 (单点)
export function normalizedToScreenPoint(
  coords: NormalizedCoordinates,
  pageWidth: number,
  pageHeight: number
): ScreenPoint | null {
  if (coords.x === undefined || coords.y === undefined) return null;
  return {
    x: coords.x * pageWidth,
    y: coords.y * pageHeight,
  };
}

// 屏幕路径 -> 归一化路径 (用于自由涂鸦)
// 路径格式: [[x, y], [x, y], ...]
export function screenToNormalizedPath(
  path: number[][],
  pageWidth: number,
  pageHeight: number
): number[][] {
  return path.map(([x, y, pressure = 1]) => [
    Math.max(0, Math.min(1, x / pageWidth)),
    Math.max(0, Math.min(1, y / pageHeight)),
    pressure,
  ]);
}

// 归一化路径 -> 屏幕路径
export function normalizedToScreenPath(
  path: number[][],
  pageWidth: number,
  pageHeight: number
): number[][] {
  return path.map(([x, y, pressure = 1]) => [
    x * pageWidth,
    y * pageHeight,
    pressure,
  ]);
}

// 验证归一化坐标是否有效
export function isValidNormalizedCoords(coords: NormalizedCoordinates): boolean {
  // 检查 rects
  if (coords.rects) {
    for (const rect of coords.rects) {
      if (rect.x1 < 0 || rect.x1 > 1 || rect.y1 < 0 || rect.y1 > 1) return false;
      if (rect.x2 < 0 || rect.x2 > 1 || rect.y2 < 0 || rect.y2 > 1) return false;
      if (rect.x1 >= rect.x2 || rect.y1 >= rect.y2) return false;
    }
  }

  // 检查单个点
  if (coords.x !== undefined) {
    if (coords.x < 0 || coords.x > 1) return false;
  }
  if (coords.y !== undefined) {
    if (coords.y < 0 || coords.y > 1) return false;
  }

  return true;
}

// 合并多个归一化矩形
export function mergeNormalizedRects(
  rects1: NormalizedCoordinates['rects'],
  rects2: NormalizedCoordinates['rects']
): NormalizedCoordinates['rects'] {
  return [...(rects1 || []), ...(rects2 || [])];
}

// 计算高亮区域的外接矩形
export function getBoundingRect(
  coords: NormalizedCoordinates,
  pageWidth: number,
  pageHeight: number
): ScreenRect | null {
  const screenRects: ScreenRect[] = [];

  if (coords.rects) {
    for (const rect of coords.rects) {
      screenRects.push({
        x: rect.x1 * pageWidth,
        y: rect.y1 * pageHeight,
        width: (rect.x2 - rect.x1) * pageWidth,
        height: (rect.y2 - rect.y1) * pageHeight,
      });
    }
  }

  if (screenRects.length === 0) return null;

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;

  for (const rect of screenRects) {
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}
