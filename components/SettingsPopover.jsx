"use client"
import { useState } from "react"
import { Globe, HelpCircle, BookOpen } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover"

export default function SettingsPopover({ children }) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start" side="top">
        <div className="p-4">
          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mb-4">Settings</div>

          <div className="space-y-1">
            <button className="flex items-center gap-3 w-full p-2 text-sm text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg">
              <Globe className="h-4 w-4" />
              <span>Language</span>
            </button>

            <button className="flex items-center gap-3 w-full p-2 text-sm text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg">
              <HelpCircle className="h-4 w-4" />
              <span>Get help</span>
            </button>

            <button className="flex items-center gap-3 w-full p-2 text-sm text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg">
              <BookOpen className="h-4 w-4" />
              <span>About Rajneeti.help</span>
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <div className="text-xs text-zinc-500 dark:text-zinc-400 text-center">
              <div className="font-medium">Rajneeti.help</div>
              <div className="mt-1">Smart Political Insights, Powered by AI</div>
              <div className="mt-2">Built by Arnav, Kailash, Manoj, Prajjwal</div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}