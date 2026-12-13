import { route } from '@/wayfinder';
export const store = route('post', '/settings/teams/{team}/invitations');
export const destroy = route('delete', '/settings/teams/{team}/invitations/{invitation}');
export default { destroy, store };
