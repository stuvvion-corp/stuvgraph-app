import { route } from '@/wayfinder';
export const sendTest = route('post', '/{current_team}/email/send-test');
export default { sendTest };
