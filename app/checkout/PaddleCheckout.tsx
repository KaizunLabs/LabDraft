"use client";

import Script from "next/script";
import { useRef, useState } from "react";

type Paddle = {
  Initialize(options: {
    token: string;
    checkout: { settings: { displayMode: "overlay"; successUrl: string } };
    eventCallback: (event: { name: string }) => void;
  }): void;
};

export default function PaddleCheckout({ token }: { token: string }) {
  const initialized = useRef(false);
  const [message, setMessage] = useState("Opening secure checkout…");
  const unavailable = () => setMessage("Could not open Paddle checkout. Return to Plans to try again.");

  function initialize() {
    if (initialized.current) return;
    const paddle = (window as Window & { Paddle?: Paddle }).Paddle;
    if (!paddle) return unavailable();
    try {
      paddle.Initialize({
        token,
        checkout: { settings: { displayMode: "overlay", successUrl: new URL("/dashboard/billing", window.location.origin).href } },
        eventCallback: ({ name }) => {
          if (name === "checkout.error") unavailable();
          if (name === "checkout.loaded") setMessage("Complete payment in the Paddle checkout.");
          if (name === "checkout.closed") setMessage("Checkout closed. Return to Plans to reopen it.");
        }
      });
      initialized.current = true;
    } catch {
      unavailable();
    }
  }

  return (
    <>
      <Script src="https://cdn.paddle.com/paddle/v2/paddle.js" onReady={initialize} onError={unavailable} />
      <p role="status" className="mt-3 text-ld-text2">{message}</p>
    </>
  );
}
