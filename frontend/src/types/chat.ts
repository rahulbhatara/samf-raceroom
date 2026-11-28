export interface ChatMessage {
  id: number;
  sender: string;
  message: string;
  timestamp: number;
  color?: string;
}
