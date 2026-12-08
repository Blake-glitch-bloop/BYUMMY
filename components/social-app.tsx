'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUp, ArrowDown, ArrowLeft, Search, Home, TrendingUp, Bookmark, Compass, MessageCircle, Share2, ChevronDown, Flame, Sparkles, CakeSlice, Sun, Menu, X, Check } from 'lucide-react';
import { communities } from '@/lib/data';
import { listPosts, getPost, listComments, errorMessage } from '@/lib/appwrite';
import { postView, commentView, type PostView as Post } from '@/lib/post-view';
import { NewPostForm, CommentForm } from './post-forms';
import { useAuth } from './auth-provider';
import { AuthNav } from './auth-nav';

function CommunityIcon({ slug, small = false }: { slug: string; small?: boolean }) {
  const community = communities.find(c => c.slug === slug)!;
  return <span className={`community-icon ${community.color} ${small ? 'small' : ''}`}>{community.symbol}</span>;
}

function Landscape() {
  return <div className="landscape" role="img" aria-label="An illustrated misty lake, pine trees, and layered mountain silhouettes"><div className="sun-disc"/><div className="mountain far"/><div className="mountain middle"/><div className="mountain near"/><div className="lake"/><div className="pine pine-one"/><div className="pine pine-two"/><div className="pine pine-three"/><span className="photo-caption">A moment of stillness.</span></div>;
}

function Vote({ count }: { count: number }) {
  return <span className="vote-control" aria-label={`${count} votes`}><ArrowUp size={16}/><span>{count}</span></span>;
}

function PostCard({ post, full = false, saved, toggleSave }: { post: Post; full?: boolean; saved: boolean; toggleSave: () => void }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/post/${post.id}/`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  }
  return <article className={`post-card ${full ? 'full-post' : ''}`}>
    <div className="post-meta"><CommunityIcon slug={post.community} small/><Link href={`/?community=${post.community}`} className="community-name">c/{post.community}</Link><span className="meta-dot">·</span><span>u/{post.author}</span><span className="meta-dot">·</span><span>{post.time}</span></div>
    <h2>{full ? post.title : <Link href={`/post/${post.id}/`}>{post.title}</Link>}</h2>
    {full ? post.body.map((paragraph, i) => <p className="post-body" key={i}>{paragraph}</p>) : <p className="excerpt">{post.excerpt}</p>}
    {post.image && <Link href={`/post/${post.id}/`} aria-label="View quiet morning post"><Landscape/></Link>}
    <div className="post-bottom"><div className="post-actions"><Vote count={post.votes}/><Link href={`/post/${post.id}/#comments`} className="action comments-link"><MessageCircle size={16}/><span>{post.commentCount}<span className="comment-word"> comments</span></span></Link><button className="action share-button" onClick={share}>{copied ? <Check size={16}/> : <Share2 size={16}/>}<span>{copied ? 'Copied!' : 'Share'}</span></button></div><div className="post-end"><span className={`tag ${post.tag === 'Original content' ? 'original' : ''}`}>{post.tag}</span><button className={`save-button ${saved ? 'saved' : ''}`} aria-label={saved ? 'Unsave post' : 'Save post'} aria-pressed={saved} onClick={toggleSave}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'}/></button></div></div>
  </article>;
}

export function SocialApp({ detailId, createMode = false }: { detailId?: string; createMode?: boolean }) {
  const { user, loading: authLoading } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [detail, setDetail] = useState<Post>();
  const [loading, setLoading] = useState(!createMode);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const isSubpage = Boolean(detailId || createMode);
  useEffect(() => {
    if (createMode) return;
    let cancelled = false;
    setLoading(true); setLoadError(''); setDetail(undefined);
    async function load() {
      try {
        if (detailId) {
          const [post, comments] = await Promise.all([getPost(detailId), listComments(detailId)]);
          if (!cancelled) setDetail(postView(post, comments));
        } else {
          const results = await listPosts();
          if (!cancelled) setPosts(results.map(post => postView(post, [], post.commentCount)));
        }
      } catch (error) { if (!cancelled) setLoadError(errorMessage(error)); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [detailId, createMode, reload]);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('home');
  const [community, setCommunity] = useState('all');
  const [sort, setSort] = useState('Popular');
  const [saved, setSaved] = useState<string[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const topic = params.get('community');
    const view = params.get('view');
    if (view && ['home', 'popular', 'explore', 'saved'].includes(view)) setActive(view);
    if (params.get('q')) setQuery(params.get('q')!);
    try { setSaved(JSON.parse(sessionStorage.getItem('cakeparty-saved') || '[]')); } catch { /* Keep browsing when storage is unavailable. */ }
    if (topic && communities.some(c => c.slug === topic)) setCommunity(topic);
  }, []);
  const toggleSave = (id: string) => setSaved(old => {
    const next = old.includes(id) ? old.filter(x => x !== id) : [...old, id];
    try { sessionStorage.setItem('cakeparty-saved', JSON.stringify(next)); } catch { /* Saving still works in memory. */ }
    return next;
  });
  function navigate(section: string, topic = 'all') { setActive(section); setCommunity(topic); setMobileOpen(false); }
  let filtered = posts.filter(p => (community === 'all' || p.community === community) && (active !== 'saved' || saved.includes(p.id)) && `${p.title} ${p.excerpt} ${p.author} ${p.community}`.toLowerCase().includes(query.toLowerCase()));
  if (sort === 'New') filtered = [...filtered].sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  if (sort === 'Top' || active === 'popular') filtered = [...filtered].sort((a,b) => b.votes - a.votes);
  const selected = communities.find(c => c.slug === community);
  return <>
    <header className="navbar"><div className="nav-inner"><button className="mobile-menu" aria-label="Toggle navigation" onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X/> : <Menu/>}</button><Link href="/" className="brand"><span className="brand-icon"><CakeSlice size={25} strokeWidth={1.7}/></span><span><span className="brand-title">reddit <b>byummy</b></span><span className="brand-subtitle">version CAKEPARTY</span></span></Link><div className="search-wrap"><Search size={18}/><input aria-label="Search posts" placeholder="Find your next rabbit hole" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (isSubpage && e.key === 'Enter') window.location.href = `/?q=${encodeURIComponent(query)}`; }}/><kbd>/</kbd></div><AuthNav/></div></header>
    <div className="app-layout"><aside className={`left-sidebar ${mobileOpen ? 'mobile-open' : ''}`}><nav aria-label="Main navigation" className="main-navigation">{[{id:'home',label:'Home',icon:Home},{id:'popular',label:'Popular',icon:TrendingUp},{id:'explore',label:'Explore',icon:Compass},{id:'saved',label:'Saved posts',icon:Bookmark}].map(({id,label,icon:Icon}) => isSubpage ? <Link key={id} href={`/?view=${id}`} className="sidebar-link"><Icon size={19}/>{label}</Link> : <button key={id} className={`sidebar-link ${active === id && community === 'all' ? 'active' : ''}`} onClick={() => navigate(id)}><Icon size={19}/>{label}{id === 'home' && <span className="active-dot"/>}</button>)}</nav><div className="sidebar-section"><span className="eyebrow">YOUR COMMUNITIES</span>{communities.map(c => isSubpage ? <Link href={`/?community=${c.slug}`} key={c.slug} className="sidebar-link community-link"><CommunityIcon slug={c.slug} small/>c/{c.slug}</Link> : <button className={`sidebar-link community-link ${community === c.slug ? 'active' : ''}`} key={c.slug} onClick={() => navigate('home', c.slug)}><CommunityIcon slug={c.slug} small/>c/{c.slug}</button>)}</div><div className="sidebar-note"><span>Good people.<br/>Great conversations.</span><p>Make yourself at home.</p><CakeSlice size={25} strokeWidth={1.3}/></div><div className="sidebar-footer">Made for the curious.<br/><span>CAKEPARTY © 2026</span></div></aside>
    <main>
      {!createMode && <div className="create-post-row"><span>Something worth sharing?</span><Link className="primary-button" href={user ? "/submit/" : "/login/?next=%2Fsubmit%2F"}>{authLoading ? "Checking sign-in…" : user ? "Create a post" : "Sign in to post"}</Link></div>}
      {loading && <div className="data-status" role="status">Loading conversations…</div>}
      {loadError && <div className="data-error" role="alert"><p>{loadError}</p><button className="retry-button" onClick={() => setReload(value => value + 1)}>Try again</button></div>}
      {createMode ? <><Link href="/" className="back-link"><ArrowLeft size={16}/> Back to your feed</Link><NewPostForm/></> : loading || loadError ? null : detail ? <><Link href="/" className="back-link"><ArrowLeft size={16}/> Back to your feed</Link><PostCard post={detail} full saved={saved.includes(detail.id)} toggleSave={() => toggleSave(detail.id)}/><section className="comment-section" id="comments"><div className="section-title"><h2>The conversation</h2><span>{detail.comments.length} {detail.comments.length === 1 ? 'comment' : 'comments'}</span></div><CommentForm postId={detail.id} onCreated={comment => setDetail(current => current ? { ...current, comments: [...current.comments, commentView(comment)], commentCount: current.commentCount + 1 } : current)}/>{detail.comments.length === 0 && <p className="form-caption">No comments yet. Be the first to join in.</p>}{detail.comments.map(comment => <article className="comment" key={comment.id}><div className="avatar">{comment.initials}</div><div className="comment-content"><div className="comment-meta"><strong>u/{comment.author}</strong><span>· {comment.time}</span></div><p>{comment.text}</p></div></article>)}</section></> : <>
      <section className="welcome-banner"><div><div className="banner-eyebrow"><span/> YOUR DAILY DOSE OF INTERESTING</div><h1>A little curiosity.<br/>A lot of conversation.</h1><p>Find your people. Share your perspective.</p></div><div className="banner-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><span className="art-spark">✳</span><div className="bubble bubble-front"><span/><span/><span/></div><div className="bubble bubble-back"><span/><span/></div><span className="art-star">✦</span></div></section>
      <div className="feed-heading"><div><h2>{active === 'saved' ? 'Saved for later' : active === 'explore' ? 'Explore communities' : selected ? `c/${selected.slug}` : active === 'popular' ? 'Popular right now' : 'Your daily scroll'}</h2><p>{active === 'saved' ? 'Good reads worth coming back to.' : selected ? selected.description : 'Fresh perspectives from around the community.'}</p></div><span className="feed-mark"><Sun size={17}/> Stay curious</span></div>
      {active === 'explore' ? <div className="explore-grid">{communities.map(c => <button className="explore-card" key={c.slug} onClick={() => navigate('home', c.slug)}><CommunityIcon slug={c.slug}/><h3>c/{c.slug}</h3><p>{c.description}</p><span>{c.members} members</span></button>)}</div> : <><div className="feed-toolbar"><div className="sort-tabs">{['Popular','New','Top'].map((s,i) => <button key={s} onClick={() => setSort(s)} className={sort === s ? 'selected' : ''}>{i === 0 ? <Flame size={16}/> : i === 1 ? <Sparkles size={16}/> : <TrendingUp size={16}/>} {s}</button>)}</div><div className="community-select"><select aria-label="Filter by community" value={community} onChange={e => setCommunity(e.target.value)}><option value="all">All communities</option>{communities.map(c => <option value={c.slug} key={c.slug}>{c.name}</option>)}</select><ChevronDown size={14}/></div></div><div className="feed-list">{filtered.map(post => <PostCard key={post.id} post={post} saved={saved.includes(post.id)} toggleSave={() => toggleSave(post.id)}/>)}{filtered.length === 0 && <div className="empty-state"><Bookmark size={28}/><h3>{active === 'saved' ? 'Your next good read belongs here.' : 'No conversations yet.'}</h3><p>{active === 'saved' ? 'Tap the bookmark on a post to save it for this visit.' : query || community !== 'all' ? 'Try another search or community.' : 'Start the first conversation with Create a post.'}</p></div>}</div><div className="feed-end"><span>✳</span> You’re all caught up. Start something good.</div></>}
      </>}
    </main>
    <aside className="right-sidebar"><section className="about-card"><div className="mini-label"><CakeSlice size={17}/> WELCOME TO THE PARTY</div><h2>The internet feels<br/>better together.</h2><p>A space for curious minds, fresh ideas, and conversations worth having.</p><div className="community-stats"><div><strong>125k</strong><span>curious people</span></div><div><strong>1.2k</strong><span><i/> here right now</span></div></div><div className="about-bottom">A little bit of everything. A place for you.</div></section><section className="community-card"><div className="section-title"><h2>Find your corner</h2><Compass size={17}/></div><p className="muted">Good conversations start here.</p>{communities.slice(0,4).map(c => <Link key={c.slug} href={`/?community=${c.slug}`} onClick={isSubpage ? undefined : e => {e.preventDefault();navigate('home',c.slug);}} className="recommended-community"><CommunityIcon slug={c.slug}/><div><strong>c/{c.slug}</strong><span>{c.members} members</span></div><span className="community-chevron">›</span></Link>)}{isSubpage ? <Link className="all-communities" href="/?view=explore">Explore communities</Link> : <button className="all-communities" onClick={() => navigate('explore')}>Explore all communities</button>}</section><section className="kind-card"><span>✳</span><h3>A small reminder</h3><p>Behind every username is a person.<br/>Lead with a little kindness.</p></section><footer className="right-footer"><span>Stay curious. Be kind. Have cake.</span><p>reddit byummy version CAKEPARTY</p></footer></aside>
    </div>
  </>;
}
