export interface User {
    id: string;
    name: string;
    email: string;
    role: 'owner' | 'editor' | 'client';
    subscriptionPlan: 'free' | 'pro' | 'agency';
    storageLimit?: string;
    createdAt?: string;
}

export interface Project {
    id: string;
    name: string;
    description?: string;
    ownerId: string;
    clientId?: string;
    deadline?: string;
    revisionLimit: number;
    revisionUsed: number;
    status: 'active' | 'review' | 'completed' | 'archived';
    createdAt: string;
    updatedAt: string;
    owner?: { id: string; name: string; email: string };
    client?: { id: string; name: string; email: string } | null;
    files?: ProjectFile[];
    comments?: Comment[];
    payment?: Payment | null;
    _count?: { files: number; comments: number };
}

export interface ProjectFile {
    id: string;
    projectId: string;
    fileType: 'raw' | 'export' | 'final';
    filePath: string;
    fileName: string;
    mimeType?: string;
    size: string;
    createdAt: string;
}

export interface Comment {
    id: string;
    projectId: string;
    userId: string;
    timestamp: number;
    commentText: string;
    resolved: boolean;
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
