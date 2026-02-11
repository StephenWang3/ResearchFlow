import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Spin, message, Button, Tooltip, Modal, Input } from 'antd';
import { DeleteOutlined, MessageOutlined } from '@ant-design/icons';
import * as pdfjsLib from 'pdfjs-dist';
import { GlobalWorkerOptions } from 'pdfjs-dist';
import api from '../../services/api';
import type { Annotation, AnnotationType } from '../../types';
import {
  screenToNormalizedRect,
  normalizedToScreenRect,
  screenToNormalizedPath,
  normalizedToScreenPath,
} from '../../utils/coordinate';
import { useAnnotationStore } from '../../stores/annotationStore';

const PDF_WORKER_URL = 'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;

interface Point {
  x: number;
  y: number;
}

interface PDFRendererProps {
  documentId: number;
  groupId?: number;
  activeTool: string;
  activeColor: string;
  annotations?: Annotation[];
  onAddAnnotation?: (annotation: Omit<Annotation, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
}

export function PDFRenderer({
  documentId,
  groupId,
  activeTool,
  activeColor,
  annotations = [],
  onAddAnnotation,
}: PDFRendererProps) {
  const canvasContainerRef = useRef<HTMLDivElement>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.5);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [loadingError, setLoadingError] = useState<string | null>(null);

  const [isDrawing, setIsDrawing] = useState(false);
  const [startPoint, setStartPoint] = useState<Point | null>(null);
  const [currentPoint, setCurrentPoint] = useState<Point | null>(null);
  const [inkPath, setInkPath] = useState<Point[]>([]);

  // 选中标注状态
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<number | null>(null);

  // 评论 Modal 状态
  const [commentModalVisible, setCommentModalVisible] = useState(false);
  const [pendingCommentPosition, setPendingCommentPosition] = useState<Point | null>(null);
  const [commentContent, setCommentContent] = useState('');

  // 从 store 获取删除函数
  const deleteAnnotation = useAnnotationStore?.getState()?.deleteAnnotation || (() => Promise.resolve());

  // 加载 PDF
  useEffect(() => {
    let objectUrl: string | null = null;

    const loadPdf = async () => {
      setLoadingError(null);
      try {
        const response = await api.get(`/documents/${documentId}/file`, {
          responseType: 'blob',
          params: groupId ? { group_id: groupId } : undefined,
        });
        const pdfBlob = response.data;
        objectUrl = URL.createObjectURL(pdfBlob);

        const loadingTask = pdfjsLib.getDocument(objectUrl);
        const pdf = await loadingTask.promise;
        setPdfDoc(pdf);
        setTotalPages(pdf.numPages);
      } catch (error) {
        console.error('Failed to load PDF:', error);
        setLoadingError('加载 PDF 失败');
        message.error('加载 PDF 失败');
      }
    };

    loadPdf();

    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [documentId, groupId]);

  // 获取页面尺寸并渲染
  useEffect(() => {
    if (!pdfDoc || !canvasContainerRef.current) return;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(currentPage);
        const viewport = page.getViewport({ scale });

        const canvas = canvasContainerRef.current!.querySelector('canvas') as HTMLCanvasElement;
        const context = canvas?.getContext('2d');

        if (canvas && context) {
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          setPageSize({ width: viewport.width, height: viewport.height });

          await page.render({
            canvasContext: context,
            viewport,
          }).promise;
        }
      } catch (error) {
        console.error('Failed to render page:', error);
      }
    };

    renderPage();
  }, [pdfDoc, currentPage, scale]);

  // 键盘删除事件
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedAnnotationId) {
          handleDeleteAnnotation();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedAnnotationId]);

  // 删除标注
  const handleDeleteAnnotation = async () => {
    if (!selectedAnnotationId) return;

    try {
      await deleteAnnotation(selectedAnnotationId);
      message.success('标注已删除');
      setSelectedAnnotationId(null);
    } catch (error) {
      message.error('删除标注失败');
    }
  };

  // 获取鼠标坐标
  const getMouseCoords = useCallback((e: React.MouseEvent): Point | null => {
    const container = canvasContainerRef.current;
    if (!container) return null;

    const canvas = container.querySelector('canvas');
    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }, []);

  // 点击标注选中
  const handleAnnotationClick = useCallback(
    (e: React.MouseEvent, annotationId: number) => {
      if (activeTool !== 'select') return;
      e.stopPropagation();
      setSelectedAnnotationId(annotationId === selectedAnnotationId ? null : annotationId);
    },
    [activeTool, selectedAnnotationId]
  );

  // 评论 Modal 确认
  const handleCommentModalOk = async () => {
    if (!pendingCommentPosition || !commentContent.trim()) return;
    if (!onAddAnnotation) return;

    try {
      await onAddAnnotation({
        document_id: documentId,
        group_id: groupId,
        user_id: 1,
        type: 'comment' as AnnotationType,
        page_number: currentPage,
        coordinates: {
          x: pendingCommentPosition.x,
          y: pendingCommentPosition.y,
          width: 24,
          height: 24,
        },
        color: '#1890ff',
        stroke_width: 0,
        content: commentContent.trim(),
      });
      message.success('评论已添加');
      setCommentModalVisible(false);
      setCommentContent('');
      setPendingCommentPosition(null);
    } catch (error) {
      message.error('添加评论失败');
    }
  };

  // 评论 Modal 取消
  const handleCommentModalCancel = () => {
    setCommentModalVisible(false);
    setCommentContent('');
    setPendingCommentPosition(null);
  };

  // 鼠标事件
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // 选择模式下点击空白处取消选中
      if (activeTool === 'select') {
        setSelectedAnnotationId(null);
        return;
      }

      // 评论工具：点击位置打开 Modal
      if (activeTool === 'comment') {
        const point = getMouseCoords(e);
        if (!point) return;
        setPendingCommentPosition(point);
        setCommentModalVisible(true);
        return;
      }

      if (!pdfDoc) return;

      const point = getMouseCoords(e);
      if (!point) return;

      if (activeTool === 'ink') {
        setIsDrawing(true);
        setInkPath([point]);
      } else {
        setIsDrawing(true);
        setStartPoint(point);
        setCurrentPoint(point);
      }

      e.preventDefault();
      e.stopPropagation();
    },
    [activeTool, pdfDoc, getMouseCoords]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDrawing) return;

      const point = getMouseCoords(e);
      if (!point) return;

      if (activeTool === 'ink') {
        setInkPath((prev) => [...prev, point]);
      } else {
        setCurrentPoint(point);
      }
    },
    [activeTool, isDrawing, getMouseCoords]
  );

  const handleMouseUp = useCallback(
    async (e: React.MouseEvent) => {
      if (!isDrawing) return;

      const { width, height } = pageSize;

      if (activeTool === 'ink') {
        if (inkPath.length > 1 && onAddAnnotation) {
          try {
            const normalizedPath = screenToNormalizedPath(
              inkPath.map((p) => [p.x, p.y]),
              width,
              height
            );
            await onAddAnnotation({
              document_id: documentId,
              group_id: groupId,
              user_id: 1,
              type: 'ink' as AnnotationType,
              page_number: currentPage,
              coordinates: { paths: [normalizedPath] },
              color: activeColor,
              stroke_width: 2,
              content: '',
            });
            message.success('涂鸦已保存');
          } catch (error) {
            message.error('保存涂鸦失败');
          }
        }
      } else if (startPoint && currentPoint) {
        const x = Math.min(startPoint.x, currentPoint.x);
        const y = Math.min(startPoint.y, currentPoint.y);
        const w = Math.abs(currentPoint.x - startPoint.x);
        const h = Math.abs(currentPoint.y - startPoint.y);

        if (w > 5 && h > 5 && onAddAnnotation) {
          try {
            await onAddAnnotation({
              document_id: documentId,
              group_id: groupId,
              user_id: 1,
              type: activeTool as AnnotationType,
              page_number: currentPage,
              coordinates: screenToNormalizedRect({ x, y, width: w, height: h }, width, height),
              color: activeColor,
              stroke_width: 2,
              content: '',
            });
            message.success('标注已保存');
          } catch (error) {
            message.error('保存标注失败');
          }
        }
      }

      setIsDrawing(false);
      setStartPoint(null);
      setCurrentPoint(null);
      setInkPath([]);
    },
    [activeTool, isDrawing, startPoint, currentPoint, inkPath, currentPage, documentId, groupId, activeColor, onAddAnnotation, pageSize]
  );

  // 渲染已保存的标注
  const renderAnnotations = useCallback(() => {
    const { width, height } = pageSize;
    if (width === 0 || height === 0) return null;

    const getCardPosition = (left: number, top: number, anchorWidth: number = 0) => {
      const cardWidth = 240;
      const cardHeight = 110;
      const margin = 8;
      let cardLeft = left + anchorWidth + margin;
      let cardTop = top;

      if (cardLeft + cardWidth > width - margin) {
        cardLeft = Math.max(margin, left - cardWidth - margin);
      }
      if (cardTop + cardHeight > height - margin) {
        cardTop = Math.max(margin, height - cardHeight - margin);
      }

      return { left: cardLeft, top: cardTop };
    };

    const renderAuthorCard = (
      authorName: string,
      createdTime: string,
      left: number,
      top: number,
      anchorWidth: number = 0,
      content?: string
    ) => {
      const position = getCardPosition(left, top, anchorWidth);
      return (
        <div
          style={{
            position: 'absolute',
            left: position.left,
            top: position.top,
            zIndex: 20,
            background: '#fff',
            border: '1px solid #f0f0f0',
            borderRadius: 6,
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            padding: '8px 10px',
            width: 240,
            fontSize: 12,
            lineHeight: 1.4,
            color: '#333',
            pointerEvents: 'none',
          }}
        >
          <div style={{ marginBottom: content ? 6 : 0 }}>
            <div>作者：{authorName}</div>
            <div>创建：{createdTime}</div>
          </div>
          {content ? (
            <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 6, whiteSpace: 'normal', wordBreak: 'break-word' }}>
              内容：{content}
            </div>
          ) : null}
        </div>
      );
    };

    const pageAnnotations = annotations.filter((a) => a.page_number === currentPage);

    return pageAnnotations.map((annotation) => {
      const isSelected = selectedAnnotationId === annotation.id;
      const authorName = annotation.username || `用户#${annotation.user_id}`;
      const createdTime = new Date(annotation.created_at).toLocaleString('zh-CN');

      // 评论标记
      if (annotation.type === 'comment') {
        const screenX = annotation.coordinates.x || 0;
        const screenY = annotation.coordinates.y || 0;

        return (
          <div
            key={annotation.id}
            onClick={(e) => handleAnnotationClick(e, annotation.id)}
            style={{
              position: 'absolute',
              left: screenX,
              top: screenY,
              width: 24,
              height: 24,
              pointerEvents: activeTool === 'select' ? 'auto' : 'none',
              cursor: activeTool === 'select' ? 'pointer' : 'default',
              zIndex: 15,
            }}
          >
            {/* 评论气泡图标 */}
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                background: isSelected ? '#1890ff' : '#52c41a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: isSelected ? '0 0 0 3px rgba(24, 144, 255, 0.3)' : '0 1px 3px rgba(0,0,0,0.2)',
              }}
            >
              <MessageOutlined style={{ color: '#fff', fontSize: 12 }} />
            </div>
            {/* 评论内容 */}
            {isSelected && (
              <div
                style={{
                  position: 'absolute',
                  left: 32,
                  top: 0,
                  background: '#fff',
                  border: '1px solid #f0f0f0',
                  padding: '10px 12px',
                  borderRadius: 6,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                  width: 260,
                  fontSize: 12,
                  lineHeight: 1.45,
                  whiteSpace: 'normal',
                  wordBreak: 'break-word',
                }}
              >
                <div style={{ marginBottom: 8, color: '#666', borderBottom: '1px solid #f0f0f0', paddingBottom: 6 }}>
                  <div>作者：{authorName}</div>
                  <div>创建：{createdTime}</div>
                </div>
                <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {annotation.content ? annotation.content : '无评论内容'}
                </div>
              </div>
            )}
          </div>
        );
      }

      // 其他类型标注
      if (annotation.type === 'ink') {
        const paths = annotation.coordinates.paths;
        if (!paths || paths.length === 0) return null;
        const authorName = annotation.username || `用户#${annotation.user_id}`;
        const createdTime = new Date(annotation.created_at).toLocaleString('zh-CN');

        return (
          <div
            key={annotation.id}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          >
            <svg width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0 }}>
              {paths.map((path, pathIndex) => {
                const points = normalizedToScreenPath(path, width, height);
                if (points.length < 2) return null;
                const pathData = points
                  .map((p, i) => (i === 0 ? `M ${p[0]} ${p[1]}` : `L ${p[0]} ${p[1]}`))
                  .join(' ');
                return (
                  <g key={pathIndex}>
                    <path
                      d={pathData}
                      stroke={annotation.color}
                      strokeWidth={annotation.stroke_width || 2}
                      fill="none"
                      style={{
                        filter: isSelected ? 'drop-shadow(0 0 3px #1890ff)' : 'none',
                        pointerEvents: 'none',
                      }}
                    />
                    <path
                      d={pathData}
                      stroke="transparent"
                      strokeWidth={Math.max((annotation.stroke_width || 2) + 18, 24)}
                      fill="none"
                      onClick={(e) => handleAnnotationClick(e, annotation.id)}
                      style={{
                        pointerEvents: activeTool === 'select' ? 'stroke' : 'none',
                        cursor: activeTool === 'select' ? 'pointer' : 'default',
                      }}
                    />
                  </g>
                );
              })}
            </svg>
            {isSelected &&
              (() => {
                let minX = width;
                let minY = height;
                let maxX = 0;
                paths.forEach((path) => {
                  const points = normalizedToScreenPath(path, width, height);
                  points.forEach((point) => {
                    minX = Math.min(minX, point[0]);
                    minY = Math.min(minY, point[1]);
                    maxX = Math.max(maxX, point[0]);
                  });
                });
                return renderAuthorCard(authorName, createdTime, minX, minY, Math.max(0, maxX - minX), annotation.content);
              })()}
          </div>
        );
      }

      const screenRect = normalizedToScreenRect(annotation.coordinates, width, height);
      if (!screenRect) return null;

      const style: React.CSSProperties = {
        position: 'absolute',
        left: screenRect.x,
        top: screenRect.y,
        width: screenRect.width,
        height: screenRect.height,
        pointerEvents: activeTool === 'select' ? 'auto' : 'none',
        cursor: activeTool === 'select' ? 'pointer' : 'default',
      };

      if (annotation.type === 'highlight') {
        return (
          <React.Fragment key={annotation.id}>
            <div
              onClick={(e) => handleAnnotationClick(e, annotation.id)}
              style={{
                ...style,
                backgroundColor: annotation.color + '40',
                border: `2px solid ${isSelected ? '#1890ff' : annotation.color}`,
                boxShadow: isSelected ? '0 0 0 2px #1890ff40' : 'none',
              }}
            />
            {isSelected && renderAuthorCard(authorName, createdTime, screenRect.x, screenRect.y, screenRect.width, annotation.content)}
          </React.Fragment>
        );
      }

      if (annotation.type === 'underline') {
        return (
          <React.Fragment key={annotation.id}>
            <div
              onClick={(e) => handleAnnotationClick(e, annotation.id)}
              style={{
                position: 'absolute',
                left: screenRect.x,
                top: screenRect.y + screenRect.height - 3,
                width: screenRect.width,
                height: 3,
                backgroundColor: isSelected ? '#1890ff' : annotation.color,
                boxShadow: isSelected ? '0 0 0 2px #1890ff40' : 'none',
                pointerEvents: activeTool === 'select' ? 'auto' : 'none',
                cursor: activeTool === 'select' ? 'pointer' : 'default',
              }}
            />
            {isSelected && renderAuthorCard(authorName, createdTime, screenRect.x, screenRect.y, screenRect.width, annotation.content)}
          </React.Fragment>
        );
      }

      if (annotation.type === 'rectangle') {
        return (
          <React.Fragment key={annotation.id}>
            <div
              onClick={(e) => handleAnnotationClick(e, annotation.id)}
              style={{
                ...style,
                border: `2px solid ${isSelected ? '#1890ff' : annotation.color}`,
                backgroundColor: 'transparent',
                boxShadow: isSelected ? '0 0 0 2px #1890ff40' : 'none',
              }}
            />
            {isSelected && renderAuthorCard(authorName, createdTime, screenRect.x, screenRect.y, screenRect.width, annotation.content)}
          </React.Fragment>
        );
      }

      return null;
    });
  }, [annotations, currentPage, pageSize, activeTool, selectedAnnotationId, handleAnnotationClick]);

  // 渲染预览
  const renderPreview = useCallback(() => {
    if (!isDrawing) return null;
    const { width, height } = pageSize;
    if (width === 0 || height === 0) return null;

    if (activeTool === 'ink' && inkPath.length > 0) {
      const pathData = inkPath.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(' ');
      return (
        <svg width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none', zIndex: 10 }}>
          <path d={pathData} stroke={activeColor} strokeWidth={2} fill="none" />
        </svg>
      );
    }

    if (startPoint && currentPoint) {
      const x = Math.min(startPoint.x, currentPoint.x);
      const y = Math.min(startPoint.y, currentPoint.y);
      const w = Math.abs(currentPoint.x - startPoint.x);
      const h = Math.abs(currentPoint.y - startPoint.y);

      if (w < 5 || h < 5) return null;

      if (activeTool === 'underline') {
        return (
          <div
            style={{
              position: 'absolute',
              left: x,
              top: y + h - 3,
              width: w,
              height: 3,
              backgroundColor: activeColor,
              pointerEvents: 'none',
              zIndex: 10,
            }}
          />
        );
      }

      if (activeTool === 'highlight') {
        return (
          <div
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: w,
              height: h,
              backgroundColor: activeColor + '40',
              border: `2px solid ${activeColor}`,
              pointerEvents: 'none',
              zIndex: 10,
            }}
          />
        );
      }

      if (activeTool === 'rectangle') {
        return (
          <div
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: w,
              height: h,
              border: `2px solid ${activeColor}`,
              backgroundColor: 'transparent',
              pointerEvents: 'none',
              zIndex: 10,
            }}
          />
        );
      }
    }

    return null;
  }, [isDrawing, activeTool, startPoint, currentPoint, inkPath, activeColor, pageSize]);

  // 页面导航
  const goToPage = useCallback(
    (page: number) => {
      if (page >= 1 && page <= totalPages) {
        setCurrentPage(page);
        setIsDrawing(false);
        setStartPoint(null);
        setCurrentPoint(null);
        setInkPath([]);
        setSelectedAnnotationId(null);
      }
    },
    [totalPages]
  );

  const zoomIn = () => setScale((s) => Math.min(3, s + 0.25));
  const zoomOut = () => setScale((s) => Math.max(0.5, s - 0.25));

  // 加载中
  if (!pdfDoc && !loadingError) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <Spin size="large" tip="加载 PDF 中..." />
      </div>
    );
  }

  if (loadingError) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <Spin size="large" tip={loadingError} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* 工具栏 */}
      <div
        style={{
          padding: '8px 16px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: '#fff',
        }}
      >
        <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage <= 1} style={{ padding: '4px 12px' }}>
          上一页
        </button>
        <span>
          {currentPage} / {totalPages}
        </span>
        <button onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= totalPages} style={{ padding: '4px 12px' }}>
          下一页
        </button>
        <span style={{ width: 20 }} />
        <button onClick={zoomOut} style={{ padding: '4px 12px' }}>
          缩小
        </button>
        <span>{Math.round(scale * 100)}%</span>
        <button onClick={zoomIn} style={{ padding: '4px 12px' }}>
          放大
        </button>
        <span style={{ width: 20 }} />
        <span style={{ color: selectedAnnotationId ? '#1890ff' : '#999' }}>
          {selectedAnnotationId ? '已选中标注 (按 Delete 删除)' : '选择工具点击标注'}
        </span>
        {selectedAnnotationId && (
          <Tooltip title="删除标注 (Delete)">
            <Button type="text" danger icon={<DeleteOutlined />} onClick={handleDeleteAnnotation}>
              删除
            </Button>
          </Tooltip>
        )}
      </div>

      {/* PDF 容器 */}
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          background: '#666',
          padding: 20,
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        {/* 画布容器 */}
        <div
          ref={canvasContainerRef}
          style={{
            position: 'relative',
            cursor: activeTool === 'select' ? 'default' : 'crosshair',
            background: '#fff',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {/* PDF 画布 */}
          <canvas style={{ display: 'block' }} />

          {/* 标注层 */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: pageSize.width,
              height: pageSize.height,
              pointerEvents: 'none',
            }}
          >
            {renderAnnotations()}
          </div>

          {/* 预览层 */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: pageSize.width,
              height: pageSize.height,
              pointerEvents: 'none',
            }}
          >
            {renderPreview()}
          </div>
        </div>
      </div>

      {/* 评论 Modal */}
      <Modal
        title="添加评论"
        open={commentModalVisible}
        onOk={handleCommentModalOk}
        onCancel={handleCommentModalCancel}
        okText="确认"
        cancelText="取消"
      >
        <Input.TextArea
          rows={4}
          placeholder="请输入评论内容..."
          value={commentContent}
          onChange={(e) => setCommentContent(e.target.value)}
          maxLength={500}
          showCount
        />
      </Modal>
    </div>
  );
}
