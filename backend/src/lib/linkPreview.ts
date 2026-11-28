import axios from "axios";

export interface LinkPreview {
  url: string;
  title?: string;
  description?: string;
  image?: string;
}

export const extractUrl = (text: string): string | null => {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const match = text.match(urlRegex);
  return match ? match[0] : null;
};

export const fetchLinkPreview = async (url: string): Promise<LinkPreview | null> => {
  try {
    const { data: html } = await axios.get<string>(url, {
      timeout: 5000,
      headers: { "User-Agent": "bot" },
    });

    const getMetaTag = (property: string): string => {
      const regex = new RegExp(
        `<meta[^>]*property=["']${property}["'][^>]*content=["']([^"']*)["']`,
        "i"
      );
      const match = html.match(regex);
      return match ? match[1] : "";
    };

    const title = getMetaTag("og:title");
    const description = getMetaTag("og:description");
    const image = getMetaTag("og:image");

    if (!title) return null;
    return { url, title, description, image };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Link preview fetch failed:", message);
    return null;
  }
};