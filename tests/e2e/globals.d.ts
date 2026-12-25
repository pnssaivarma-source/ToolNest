declare global {
  interface Window {
    __toolnestConsentState?: {
      status: string;
      essential: true;
      analytics: boolean;
      advertising: boolean;
      activeScriptIds: string[];
      blockedScriptIds: string[];
    };
    __toolnestAnalyticsEvents?: Array<{
      event: string;
      [key: string]: unknown;
    }>;
  }
}

export {};
