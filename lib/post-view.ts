import type { PostDocument, CommentDocument } from './appwrite';

export type CommentView = { id: string; author: string; initials: string; time: string; text: string };
export type PostView = {
  id: string; title: string; author: string; time: string; createdAt: string;
  community: string; excerpt: string; body: string[]; votes: number;
  tag: string; image?: boolean; comments: CommentView[]; commentCount: number;
};
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
export function commentView(comment: CommentDocument): CommentView {
  return { id: comment.$id, author: comment.authorName, initials: comment.authorName.slice(0, 2).toUpperCase(), time: dateLabel(comment.createdAt), text: comment.content };
}
export function postView(post: PostDocument, comments: CommentDocument[] = [], count = comments.length): PostView {
  return {
    id: post.$id, title: post.title, author: post.authorName, time: dateLabel(post.createdAt), createdAt: post.createdAt,
    community: 'general', excerpt: post.content.length > 240 ? `${post.content.slice(0, 240)}…` : post.content,
    body: post.content.split(/\n\n+/), votes: post.voteCount, tag: 'Discussion',
    comments: comments.map(commentView), commentCount: count,
  };
}
