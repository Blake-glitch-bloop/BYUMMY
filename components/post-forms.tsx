'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from './auth-provider';
import { createPost, createComment, errorMessage, type CommentDocument } from '@/lib/appwrite';

function SessionPrompt({ next }: { next: string }) {
  const { loading, error, refresh } = useAuth();
  if (loading) return <p className="form-caption" role="status">Checking your sign-in…</p>;
  if (error) return <div className="data-error" role="alert"><p>{error}</p><button className="retry-button" onClick={() => void refresh()}>Try again</button></div>;
  return <div className="sign-in-prompt"><p>Sign in to post.</p><Link className="primary-button" href={`/login/?next=${encodeURIComponent(next)}`}>Sign In</Link></div>;
}

export function NewPostForm() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError('');
    try {
      const post = await createPost(title, content);
      router.push(`/post/${post.$id}/`);
    } catch (error) { setError(errorMessage(error)); setPending(false); }
  }
  if (loading || !user) return <section className="post-card"><h1 className="form-title">Start a conversation</h1><SessionPrompt next="/submit/"/></section>;
  return <section className="post-card"><h1 className="form-title">Start a conversation</h1><p className="form-caption">Posting as {user.name.trim() || user.email} in c/general.</p><form className="content-form" onSubmit={submit}>
    <label htmlFor="post-title">Title</label><input id="post-title" value={title} onChange={e => setTitle(e.target.value)} required maxLength={300} placeholder="What’s on your mind?" disabled={pending}/>
    <label htmlFor="post-content">Content</label><textarea id="post-content" value={content} onChange={e => setContent(e.target.value)} required maxLength={10000} rows={9} placeholder="Share a little more…" disabled={pending}/>
    {error && <p className="data-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={pending || !title.trim() || !content.trim()}>{pending ? 'Publishing…' : 'Publish post'}</button>
  </form></section>;
}

export function CommentForm({ postId, onCreated }: { postId: string; onCreated: (comment: CommentDocument) => void }) {
  const { user, loading } = useAuth();
  const [content, setContent] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError(''); setSuccess('');
    try {
      const comment = await createComment(postId, content);
      onCreated(comment); setContent(''); setSuccess('Your comment was added.');
    } catch (error) { setError(errorMessage(error)); }
    finally { setPending(false); }
  }
  if (loading || !user) return <SessionPrompt next={`/post/${postId}/#comments`}/>;
  return <form className="content-form comment-form" onSubmit={submit}><label htmlFor="comment-content">Join the conversation as {user.name.trim() || user.email}</label><textarea id="comment-content" value={content} onChange={e => setContent(e.target.value)} required maxLength={10000} rows={3} placeholder="Add your perspective…" disabled={pending}/>{error && <p className="data-error" role="alert">{error}</p>}{success && <p className="form-success" role="status">{success}</p>}<button className="primary-button" disabled={pending || !content.trim()}>{pending ? 'Posting…' : 'Add comment'}</button></form>;
}
