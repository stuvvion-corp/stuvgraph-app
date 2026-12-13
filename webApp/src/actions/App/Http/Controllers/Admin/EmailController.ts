import { route } from '@/wayfinder';
export const sendTestEmail = route('post', '/{current_team}/email/send-test');
export default { sendTestEmail };
