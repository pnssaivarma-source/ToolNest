declare global {
  interface Window {
    __toolspearConsentState?: {
      status: string;
      essential: true;
      analytics: boolean;
      advertising: boolean;
      activeScriptIds: string[];
      blockedScriptIds: string[];
    };
    __toolspearAnalyticsEvents?: Array<{
      event: string;
      [key: string]: unknown;
    }>;
  }
}

export {};
