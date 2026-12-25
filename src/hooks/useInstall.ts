import { useEffect, useState } from 'react';
import { canInstall, isStandalone, subscribeInstall } from '../lib/pwa';

export const useInstall = () => {
  const [available, setAvailable] = useState(canInstall());
  const [installed] = useState(isStandalone);

  useEffect(() => subscribeInstall(setAvailable), []);

  return { available, installed };
};
