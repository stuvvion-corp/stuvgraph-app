import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/ai-insights');
export const detect = route('post', '/{current_team}/ai-insights/detect');
export default { detect, index };
