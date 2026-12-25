package render

import (
	"encoding/json"
	"errors"
	"io"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// JSON writes everything that was recorded.
func JSON(w io.Writer, run *model.Run) error { return json.NewEncoder(w).Encode(run) }

// ReadJSON reads what JSON wrote.
func ReadJSON(r io.Reader) (*model.Run, error) {
	var run model.Run
	if err := json.NewDecoder(r).Decode(&run); err != nil {
		return nil, err
	}
	if run.Format != model.Version || len(run.Procs) == 0 {
		return nil, errors.New("this is not a cmdreel recording")
	}
	for i, p := range run.Procs {
		if p == nil || p.ID != i || p.Parent >= i {
			return nil, errors.New("this recording is damaged")
		}
	}
	return &run, nil
}
