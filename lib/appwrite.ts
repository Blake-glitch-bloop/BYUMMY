import { Client, TablesDB, ID, Query, type Models } from 'appwrite';
import { requireCurrentUser } from './auth';

export type PostDocument = Models.Row & {
  title: string; content: string; authorId: string; authorName: string;
  voteCount: number; createdAt: string;
};
export type CommentDocument = Models.Row & {
  postId: string; content: string; authorId: string; authorName: string; createdAt: string;
};

const databaseId = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || '';
const postsId = process.env.NEXT_PUBLIC_APPWRITE_POSTS_COLLECTION_ID || 'posts';
const commentsId = process.env.NEXT_PUBLIC_APPWRITE_COMMENTS_COLLECTION_ID || 'comments';
let databases: TablesDB | undefined;

function db() {
  if (databases) return databases;
  const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
  const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
  if (!endpoint || !project || !databaseId) {
    throw new Error('Appwrite isn’t connected yet. Add the project settings to .env.local and restart the app.');
  }
  databases = new TablesDB(new Client().setEndpoint(endpoint).setProject(project));
  return databases;
}

// Appwrite defaults to 25 documents. Follow cursors so larger feeds stay complete.
async function listAll<T extends Models.Row>(tableId: string, queries: string[]) {
  const documents: T[] = [];
  let cursor: string | undefined;
  while (true) {
    const page = await db().listRows<T>({
      databaseId, tableId,
      queries: [...queries, Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])],
    });
    documents.push(...page.rows);
    if (page.rows.length < 100) return documents;
    cursor = page.rows[page.rows.length - 1].$id;
  }
}

export async function listPosts() {
  const posts = await listAll<PostDocument>(postsId, [Query.orderDesc('$createdAt')]);
  return Promise.all(posts.map(async post => {
    const comments = await db().listRows<CommentDocument>({
      databaseId, tableId: commentsId,
      queries: [Query.equal('postId', post.$id), Query.limit(1)],
    });
    return { ...post, commentCount: comments.total };
  }));
}

export function getPost(id: string) {
  return db().getRow<PostDocument>({ databaseId, tableId: postsId, rowId: id });
}

export function listComments(postId: string) {
  return listAll<CommentDocument>(commentsId, [Query.equal('postId', postId), Query.orderAsc('$createdAt')]);
}

export async function createPost(title: string, content: string) {
  const cleanTitle = title.trim();
  const cleanContent = content.trim();
  if (!cleanTitle || !cleanContent) throw new Error('Add a title and some content before posting.');
  if (cleanTitle.length > 300 || cleanContent.length > 10000) throw new Error('Keep the title under 300 characters and content under 10,000 characters.');
  const user = await requireCurrentUser();
  return db().createRow<PostDocument>({
    databaseId, tableId: postsId, rowId: ID.unique(),
    data: { title: cleanTitle, content: cleanContent, authorId: user.$id, authorName: user.name.trim() || user.email, voteCount: 0, createdAt: new Date().toISOString() },
  });
}

export async function createComment(postId: string, content: string) {
  const cleanContent = content.trim();
  if (!cleanContent) throw new Error('Write a comment before posting.');
  if (cleanContent.length > 10000) throw new Error('Keep comments under 10,000 characters.');
  const user = await requireCurrentUser();
  // Avoid creating comments for a missing or deleted post.
  await getPost(postId);
  return db().createRow<CommentDocument>({
    databaseId, tableId: commentsId, rowId: ID.unique(),
    data: { postId, content: cleanContent, authorId: user.$id, authorName: user.name.trim() || user.email, createdAt: new Date().toISOString() },
  });
}

export function errorMessage(error: unknown) {
  const code = (error as { code?: number })?.code;
  if (code === 401 || code === 403) return 'Appwrite denied access. Please check your sign-in status and permissions.';
  if (code === 404) return 'This post or collection could not be found. Check the link and Appwrite project settings.';
  return error instanceof Error ? error.message : 'Couldn’t reach Appwrite. Please try again.';
}
