export interface User {
    id: string;
    name: string;
    email: string;
    role: 'owner' | 'editor' | 'client';
    subscriptionPlan: 'free' | 'pro' | 'agency';
    studioId?: string;
    storageLimit?: string;
    createdAt?: string;
}

export interface Project {
    id: string;
    name: string;
    description?: string;
    ownerId: string;
    studioId?: string;
    deadline?: string;
    revisionLimit: number;
    revisionUsed: number;
    status: 'active' | 'review' | 'completed' | 'archived';
    createdAt: string;
    updatedAt: string;
    owner?: { id: string; name: string; email: string };
    members?: ProjectMember[];
    files?: ProjectFile[];
    comments?: Comment[];
    payment?: Payment | null;
    _count?: { files: number; comments: number };
}

export interface ProjectMember {
    id: string;
    projectId: string;
    userId: string;
    role: 'editor' | 'client';
    user: { id: string; name: string; email: string };
}

export interface ProjectFile {
    id: string;
    projectId: string;
    fileType: 'raw' | 'export' | 'review' | 'final';
    filePath: string;
    fileName: string;
    mimeType?: string;
    size: string;
    notes?: string;
    externalLinks?: { name: string; url: string }[];
    attachments?: ProjectFile[];
    parentId?: string;
    uploadedById?: string;
    uploadedBy?: { id: string; name: string; role: string };
    createdAt: string;
}

export interface Comment {
    id: string;
    projectId: string;
    userId: string;
    timestamp: number;
    commentText: string;
    resolved: boolean;
    isDraft?: boolean;
    createdAt: string;
    user?: { id: string; name: string; role: string };
}

export interface Payment {
    id: string;
    projectId: string;
    amount: string;
    status: 'pending' | 'paid';
    paymentDate?: string;
    note?: string;
    createdAt: string;
}

export type OrderStatus =
    | 'pending' | 'accepted' | 'working'
    | 'in_review' | 'delivered' | 'completed'
    | 'archived' | 'declined';

export interface Order {
    id: string;
    projectId: string;
    clientId: string;
    assignedEditorId?: string | null;
    title: string;
    description?: string;
    externalLink?: string;
    status: OrderStatus;
    declineReason?: string;
    rawFileId?: string;
    createdAt: string;
    updatedAt: string;
    client: { id: string; name: string; role: string };
    assignedEditor?: { id: string; name: string; role: string } | null;
    rawFile?: { id: string; fileName: string; fileType: string } | null;
    files?: {
        id: string; fileName: string; fileType: string;
        mimeType?: string; size: string; orderId?: string;
        uploadedById?: string; createdAt: string;
    }[];
}
