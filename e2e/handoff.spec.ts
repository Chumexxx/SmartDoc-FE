import { expect, test } from '@playwright/test';
import { demo, endConsultation, signIn } from './support';

/**
 * The core journey, across two real browsers: a patient describes an emergency to the assistant, a doctor is
 * alerted, accepts the case, and the two talk in real time.
 */
test('emergency: patient → AI triage → doctor accepts → live chat', async ({ browser }) => {
  test.slow();
  const patientCtx = await browser.newContext();
  const doctorCtx = await browser.newContext();
  const patient = await patientCtx.newPage();
  const doctor = await doctorCtx.newPage();

  // The patient starts a health check and reports red-flag symptoms.
  await signIn(patient, demo.patient);
  await patient.getByRole('button', { name: /start now/i }).click();
  await expect(patient).toHaveURL(/\/app\/consultations\/[0-9a-f-]{36}$/);
  const consultationUrl = patient.url();
  const box = patient.getByPlaceholder(/describe how you feel/i);
  await box.fill('I have severe chest pain spreading to my left arm and I cannot breathe');
  await patient.getByRole('button', { name: /^send$/i }).click();

  // Emergency advice straight away, with a way to call 112.
  const banner = patient.getByRole('alert').filter({ hasText: /emergency/i });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole('link', { name: /call 112/i })).toHaveAttribute('href', 'tel:112');
  await expect(patient.getByText(/alerting a SmartDoc doctor/i)).toBeVisible();

  // An on-duty doctor sees it in the queue and accepts it.
  await signIn(doctor, demo.doctor);
  const card = doctor.locator('li, article, section > div').filter({ hasText: /Chioma/ }).filter({ has: doctor.getByRole('button', { name: 'Accept' }) }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Accept' }).click();
  await expect(doctor).toHaveURL(/\/app\/consultations\/[0-9a-f-]{36}$/);
  expect(doctor.url().split('/').pop()).toBe(consultationUrl.split('/').pop());

  // The doctor writes; the patient sees it arrive without reloading.
  const hello = `I am Dr Musa Bello. I have read your history. ${Date.now()}`;
  await doctor.getByPlaceholder(/write a message to the patient/i).fill(hello);
  await doctor.getByRole('button', { name: /^send$/i }).click();
  await expect(patient.getByText(hello)).toBeVisible({ timeout: 15_000 });

  // The patient ends the consultation; the doctor's view shows it closed too.
  await endConsultation(patient);
  await expect(doctor.getByText(/this consultation is closed/i)).toBeVisible({ timeout: 15_000 });

  await patientCtx.close();
  await doctorCtx.close();
});
