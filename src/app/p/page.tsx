"use client";
import { Suspense, useEffect } from "react";
import { AsyncPage, PageSkeleton } from "@/demo/async-page";
import Impl from "./impl";

export default function Page() {
  useEffect(() => { document.title = "Ota-ona portali" + " · ZIYO OS demo"; }, []);
  return <Suspense fallback={<PageSkeleton />}><AsyncPage page={Impl as never} paramKeys={["token"]} /></Suspense>;
}
