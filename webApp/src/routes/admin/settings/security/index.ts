import { route } from '@/wayfinder';
import sessionsGroup from './sessions';
export const update = route('patch', '/{current_team}/settings/security');
export const sessions = sessionsGroup;
export default { sessions, update };
