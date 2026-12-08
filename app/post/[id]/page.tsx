import { SocialApp } from '@/components/social-app';
export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SocialApp detailId={id} />;
}
