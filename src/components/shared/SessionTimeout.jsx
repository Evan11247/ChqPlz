import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Clock } from 'lucide-react';

const TIMEOUT_DURATION = 30 * 60 * 1000; // 30 minutes in milliseconds
const WARNING_DURATION = 2 * 60 * 1000; // Show warning 2 minutes before timeout

export default function SessionTimeout() {
  const navigate = useNavigate();
  const [showWarning, setShowWarning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(120); // 2 minutes in seconds
  const timeoutRef = useRef(null);
  const warningTimeoutRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const lastActivityRef = useRef(Date.now());

  const resetTimer = () => {
    lastActivityRef.current = Date.now();
    
    // Clear existing timers
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    
    // Hide warning if shown
    setShowWarning(false);
    
    // Set warning timer (28 minutes)
    warningTimeoutRef.current = setTimeout(() => {
      setShowWarning(true);
      setTimeLeft(120); // Reset to 2 minutes
      
      // Start countdown
      countdownIntervalRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }, TIMEOUT_DURATION - WARNING_DURATION);
    
    // Set logout timer (30 minutes)
    timeoutRef.current = setTimeout(() => {
      handleLogout();
    }, TIMEOUT_DURATION);
  };

  const handleLogout = async () => {
    // Clear all timers
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    
    try {
      // Log the session timeout
      const user = await base44.auth.me().catch(() => null);
      if (user) {
        await base44.entities.LoginAttempt.create({
          username: user.email || user.username,
          user_id: user.id,
          success: false,
          failure_reason: 'SESSION_TIMEOUT',
          ip_address: 'client-side',
          user_agent: navigator.userAgent
        }).catch(err => console.error('Failed to log timeout:', err));
      }
      
      await base44.auth.logout();
      toast.error('Session expired — please log in again');
      navigate(createPageUrl('Dashboard')); // Base44 will redirect to login
    } catch (error) {
      console.error('Logout error:', error);
      navigate(createPageUrl('Dashboard'));
    }
  };

  const handleStayLoggedIn = () => {
    resetTimer();
    toast.success('Session extended');
  };

  useEffect(() => {
    // Check if user is authenticated
    base44.auth.me()
      .then(() => {
        // User is authenticated, start session timer
        resetTimer();
        
        // Activity tracking events
        const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
        
        const handleActivity = () => {
          // Only reset if last activity was more than 1 minute ago
          // This prevents too frequent timer resets
          if (Date.now() - lastActivityRef.current > 60000) {
            resetTimer();
          }
        };
        
        events.forEach(event => {
          document.addEventListener(event, handleActivity);
        });
        
        // Cleanup
        return () => {
          events.forEach(event => {
            document.removeEventListener(event, handleActivity);
          });
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
          if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
          if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
        };
      })
      .catch(() => {
        // User not authenticated, don't start timer
      });
  }, []);

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-600" />
            Session Timeout Warning
          </AlertDialogTitle>
          <AlertDialogDescription>
            Your session will expire in <strong className="text-amber-600 text-lg">{formatTime(timeLeft)}</strong> due to inactivity.
            <br /><br />
            Click "Stay Logged In" to extend your session, or you'll be automatically logged out.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={handleStayLoggedIn} className="bg-blue-600 hover:bg-blue-700">
            Stay Logged In
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}