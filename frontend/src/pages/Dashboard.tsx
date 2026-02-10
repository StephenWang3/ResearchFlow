import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, message, Card, Empty, Progress } from 'antd';
import { InboxOutlined, FilePdfOutlined } from '@ant-design/icons';
import type { UploadFile, UploadProps } from 'antd';
import { useDocumentStore } from '../stores/documentStore';
import { documentService } from '../services/documentService';

const { Dragger } = Upload;

export function Dashboard() {
  const navigate = useNavigate();
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  // 只读取状态
  const documents = useDocumentStore((state) => state.documents);
  const uploadProgress = useDocumentStore((state) => state.uploadProgress);
  const isLoading = useDocumentStore((state) => state.isLoading);

  // 获取操作函数
  const fetchDocuments = useDocumentStore.getState().fetchDocuments;
  const uploadDocument = useDocumentStore.getState().uploadDocument;

  // 页面加载时获取文档列表
  useEffect(() => {
    const loadDocuments = async () => {
      try {
        await fetchDocuments();
      } catch (error) {
        console.error('Failed to load documents:', error);
      } finally {
        setIsInitialLoading(false);
      }
    };
    loadDocuments();
  }, [fetchDocuments]);

  const handleChange: UploadProps['onChange'] = async ({ file }) => {
    if (file.status === 'uploading') {
      try {
        message.loading({ content: '上传中...', key: 'upload' });

        await uploadDocument(file.originFileObj as File, (progress) => {
          message.loading({ content: `上传中: ${progress}%`, key: 'upload' });
        });

        message.success({ content: '上传成功', key: 'upload' });
        await fetchDocuments();
      } catch (error) {
        console.error('Upload error:', error);
        message.error({ content: '上传失败', key: 'upload' });
      }
    }
  };

  const openDocument = (doc: (typeof documents)[0]) => {
    navigate(`/documents/${doc.id}`);
  };

  const showLoading = isInitialLoading || isLoading;

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <Dragger
          accept=".pdf"
          showUploadList={false}
          onChange={handleChange}
          multiple
          disabled={showLoading}
          style={{ padding: 24 }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽 PDF 文件到此区域上传</p>
          <p className="ant-upload-hint">
            支持单个或批量上传，系统会自动检测重复文件
          </p>
        </Dragger>
        {uploadProgress > 0 && uploadProgress < 100 && (
          <Progress percent={uploadProgress} status="active" />
        )}
      </div>

      <h2 style={{ marginBottom: 16 }}>我的文档</h2>

      {showLoading ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          加载中...
        </div>
      ) : documents.length === 0 ? (
        <Empty description="暂无文档，上传一个 PDF 开始吧" />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
            gap: 16,
          }}
        >
          {documents.map((doc) => (
            <Card
              key={doc.id}
              hoverable
              onClick={() => openDocument(doc)}
              style={{ cursor: 'pointer' }}
              cover={
                <div
                  style={{
                    height: 120,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#f5f5f5',
                  }}
                >
                  <FilePdfOutlined style={{ fontSize: 48, color: '#f5222d' }} />
                </div>
              }
            >
              <Card.Meta
                title={doc.title.length > 20 ? doc.title.slice(0, 20) + '...' : doc.title}
                description={`${doc.page_count} 页`}
              />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
