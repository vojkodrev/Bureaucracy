package main

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"
)

type CodeReviewJobHandler struct {
	codexPath string
}

func NewCodeReviewJobHandler(config *AppConfig) *CodeReviewJobHandler {
	return &CodeReviewJobHandler{codexPath: config.CodeReviewCodexPath}
}

func (handler *CodeReviewJobHandler) Name() string {
	return "project_code_review"
}

func (handler *CodeReviewJobHandler) Handle(ctx context.Context) error {
	runner, err := filepath.Abs(filepath.Join("..", "review", "run.ps1"))
	if err != nil {
		return fmt.Errorf("resolve project code review runner: %w", err)
	}

	shell := "pwsh"
	if runtime.GOOS == "windows" {
		shell = "powershell.exe"
	}

	ctx, cancel := context.WithTimeout(ctx, time.Hour)
	defer cancel()
	process := exec.CommandContext(ctx, shell, "-NoProfile", "-NonInteractive", "-File", runner, "-CodexPath", handler.codexPath)
	process.Stdout = os.Stdout
	process.Stderr = os.Stderr
	if err := process.Run(); err != nil {
		if ctx.Err() != nil {
			return fmt.Errorf("run project code review: %w", ctx.Err())
		}
		return fmt.Errorf("run project code review with %s: %w", shell, err)
	}
	return nil
}
