import { route } from '@/wayfinder';
export const destroy = route('delete', '/{current_team}/settings/security/sessions/{sessionId}');
export default { destroy };
