// 文档类型 (与后端 snake_case 保持一致)
export interface Document {
  id: number;
  title: string;
  file_path: string;
  file_hash: string;
  file_size: number;
  page_count: number;
  doi?: string;
  authors?: string;  // 后端是 string
  journal?: string;
  publication_year?: number;
  abstract?: string;
  owner_id: number;
  created_at: string;
  updated_at: string;
}

// 标注类型
export type AnnotationType = 'highlight' | 'underline' | 'rectangle' | 'text' | 'ink' | 'note' | 'comment';

export interface Annotation {
  id: number;
  document_id: number;
  user_id: number;
  username?: string;
  group_id?: number | null;
  source_annotation_id?: number | null;
  type: AnnotationType;
  page_number: number;
  coordinates: NormalizedCoordinates;
  color: string;
  stroke_width: number;
  content?: string;
  is_locked?: boolean;
  created_at: string;
  updated_at: string;
}

// 归一化坐标
export interface NormalizedCoordinates {
  rects?: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }>;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  paths?: number[][][]; // [[[x, y], [x, y], ...], ...]
}

// 标注连接
export interface AnnotationConnection {
  id: number;
  source_annotation_id: number;
  target_annotation_id: number;
  relation_type: string;
  created_at: string;
}

// 知识图谱节点
export interface GraphNode {
  id: string;
  type: 'annotation' | 'concept';
  position: { x: number; y: number };
  data: {
    label: string;
    annotation_type?: AnnotationType;
    page_number?: number;
    color?: string;
    annotation_data?: Annotation;
  };
}

// 知识图谱边
export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type?: string;
  relation_type?: string;
  label?: string;
}

// 知识图谱
export interface KnowledgeGraph {
  id: number;
  document_id: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  layout_config?: Record<string, unknown>;
  updated_at: string;
}

// 用户类型 (与后端一致)
export interface User {
  id: number;
  email: string;
  username: string;
  avatar_url?: string;  // 后端没有这个字段
  created_at: string;
}

// 认证响应
export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

// 创建标注请求
export interface CreateAnnotationRequest {
  document_id: number;
  group_id?: number;
  type: AnnotationType;
  page_number: number;
  coordinates: NormalizedCoordinates;
  color?: string;
  stroke_width?: number;
  content?: string;
}

// 小组成员
export interface GroupMember {
  user_id: number;
  username: string;
  email: string;
  role: string;
  joined_at: string;
}

// 小组
export interface Group {
  id: number;
  name: string;
  description?: string;
  owner_id: number;
  created_at: string;
  updated_at: string;
  member_count: number;
}

export interface GroupDetail extends Group {
  members: GroupMember[];
}
