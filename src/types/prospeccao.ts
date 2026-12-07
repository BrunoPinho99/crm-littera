export type SchoolSegment = 'ensino_medio' | 'cursinho' | 'ambos';

export type SchoolStatus =
  | 'minerada'
  | 'na_cadencia'
  | 'contato_enviado'
  | 'respondeu'
  | 'reuniao_agendada'
  | 'descartada';

export type MessageChannel = 'email' | 'whatsapp';

export type MessageDirection = 'outbound' | 'inbound';

export type SenderType = 'agent' | 'human' | 'lead';

export type DeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'opened'
  | 'replied'
  | 'failed';

export type MeetingStatus = 'scheduled' | 'completed' | 'no_show';

export interface School {
  id: string;
  name: string;
  city: string;
  state: string;
  segment: SchoolSegment;
  estimated_students: number;
  website: string | null;
  instagram: string | null;
  fit_score: number;
  pain_point_summary: string;
  status: SchoolStatus;
  cadence_id: string | null;
  current_step_label: string;
  last_activity_at: string;
  created_at: string;
}

export interface DecisionMaker {
  id: string;
  school_id: string;
  full_name: string;
  role: string;
  email: string | null;
  email_verified: boolean;
  whatsapp: string | null;
  whatsapp_verified: boolean;
  linkedin_url: string | null;
  is_primary: boolean;
}

export interface Message {
  id: string;
  school_id: string;
  decision_maker_id: string;
  channel: MessageChannel;
  direction: MessageDirection;
  sender_type: SenderType;
  subject: string | null;
  body: string;
  delivery_status: DeliveryStatus;
  opened_count: number;
  created_at: string;
}

export interface Meeting {
  id: string;
  school_id: string;
  decision_maker_id: string;
  scheduled_for: string;
  meeting_link: string | null;
  notes: string | null;
  status: MeetingStatus;
}

export interface SchoolWithRelations extends School {
  decision_makers: DecisionMaker[];
  messages: Message[];
  meetings?: Meeting[];
  data_source?: 'supabase' | 'mock';
}
