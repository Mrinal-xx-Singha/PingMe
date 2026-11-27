import { Request, Response } from "express";
import axios from "axios";

interface DevToArticle {
  id: number;
  title: string;
  url: string;
  user: { username: string };
  cover_image: string | null;
  social_image: string | null;
}

export const getNews = async (req: Request, res: Response): Promise<void> => {
  try {
    const response = await axios.get<DevToArticle[]>(
      "https://dev.to/api/articles?per_page=10"
    );
    const articles = response.data.map((post: DevToArticle) => ({
      id: post.id,
      title: post.title,
      link: post.url,
      author: post.user.username,
      thumbnail: post.cover_image || post.social_image,
    }));
    res.status(200).json(articles);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error fetching news:", message);
    res.status(500).json({ error: "Failed to fetch news feed" });
  }
};