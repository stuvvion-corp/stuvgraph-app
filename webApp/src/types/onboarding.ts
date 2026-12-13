import { Team } from "./teams";

export type Option = { value: string; label: string };
export type Template = {
    id: string;
    label: string;
    description: string;
    pages: string[];
    recommended: boolean
};

/** El plan y el pago se eligen en el portal de Management: el asistente solo configura el proyecto. */
export type Props = {
    team: Team;
    businessTypes: Option[];
    projectTypes: Option[];
    templates: Template[];
};

export type AuthProps = { auth: { user: { id: number | string; name: string; email: string } } };
