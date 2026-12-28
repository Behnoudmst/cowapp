import { SearchIcon } from "lucide-react";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SearchForm({ folder, search }: { folder: string; search: string }) {
  return (
    <Form action="/" role="search" className="relative">
      <input type="hidden" name="folder" value={folder} />
      <Button
        type="submit"
        variant="ghost"
        aria-label="Search"
        className="absolute top-0 left-0 size-11 rounded-full text-muted-foreground"
      >
        <SearchIcon className="size-5" />
      </Button>
      <Input
        name="q"
        type="search"
        defaultValue={search}
        aria-label="Search this folder"
        placeholder="Search this folder"
        className="h-11 rounded-full border-transparent bg-muted pr-4 pl-11 md:text-base dark:bg-muted"
      />
    </Form>
  );
}
