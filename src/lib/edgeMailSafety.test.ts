import {describe, expect, it} from 'vitest';
import {isAllowedMailRecipient,resolveMailSender,normalizeReplyTo,resolveNotificationSmtp} from '../../supabase/functions/_shared/mail-safety';
import {resolveEdgeAppUrl} from '../../supabase/functions/_shared/app-url';
const stage='https://hvnstyscziykayzadnzn.supabase.co';
const production='https://ilvqopsvyacegotplstw.supabase.co';
describe('isolated staging mail',()=>{
 it('fails closed without a configured QA recipient',()=>expect(isAllowedMailRecipient('a@example.com',stage,undefined)).toBe(false));
 it('permits only the approved address case insensitively',()=>{expect(isAllowedMailRecipient('QA@example.com',stage,'qa@example.com')).toBe(true);expect(isAllowedMailRecipient('customer@example.com',stage,'qa@example.com')).toBe(false)});
 it('preserves normal production mail when no QA recipient is configured',()=>expect(isAllowedMailRecipient('customer@example.com',production,undefined)).toBe(true));
 it('does not mistake a Resend SMTP login for a sender',()=>{expect(resolveMailSender('resend',undefined)).toBeUndefined();expect(resolveMailSender('resend',undefined,'hello@mail.usejerin.app')).toBe('hello@mail.usejerin.app');expect(resolveMailSender('support@example.com',undefined)).toBe('support@example.com');expect(resolveMailSender('resend','invalid')).toBeUndefined()});
 it('accepts a single business reply-to and rejects headers or address lists',()=>{expect(normalizeReplyTo(' sales@example.com ')).toBe('sales@example.com');expect(normalizeReplyTo('a@example.com,b@example.com')).toBeUndefined();expect(normalizeReplyTo('x@example.org\r\nBcc: other@example.com')).toBeUndefined();expect(normalizeReplyTo('')).toBeUndefined()});

 it('uses dedicated notification credentials without mixing them with client mail',()=>{
  const values:Record<string,string>={SMTP_HOST:'smtp.example.com',SMTP_USER:'client-login',SMTP_PASSWORD:'client-test',JERIN_CLIENT_FROM_EMAIL:'hello@mail.usejerin.app',JERIN_NOTIFICATION_SMTP_HOST:'smtp.resend.com',JERIN_NOTIFICATION_SMTP_USER:'resend',JERIN_NOTIFICATION_SMTP_PASSWORD:'notify-test',JERIN_NOTIFICATION_FROM_EMAIL:'notifications@notify.usejerin.app'};
  expect(resolveNotificationSmtp(n=>values[n])).toEqual({host:'smtp.resend.com',user:'resend',password:'notify-test',fromAddress:'notifications@notify.usejerin.app'});
  delete values.JERIN_NOTIFICATION_SMTP_PASSWORD;expect(resolveNotificationSmtp(n=>values[n])).toBeUndefined();
  for(const key of Object.keys(values))if(key.startsWith('JERIN_NOTIFICATION_'))delete values[key];
  expect(resolveNotificationSmtp(n=>values[n])).toEqual({host:'smtp.example.com',user:'client-login',password:'client-test',fromAddress:'hello@mail.usejerin.app'});
 });
 it('uses matching origins even when a legacy app URL is configured',()=>{expect(resolveEdgeAppUrl('https://ordo.inspirarestudio.com',stage)).toBe('https://staging.usejerin.app');expect(resolveEdgeAppUrl('https://staging.usejerin.app',production)).toBe('https://workspace.usejerin.app')});
});
